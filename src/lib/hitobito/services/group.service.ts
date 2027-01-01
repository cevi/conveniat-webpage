import type { HitobitoClient } from '@/lib/hitobito/client';
import { z } from 'zod';

/** A group as the JSON:API lists it. */
export interface GroupSummary {
  id: string;
  name: string;
}

interface GroupListResponse {
  data?: Array<{ id?: string; attributes?: { name?: string } }>;
  links?: { next?: string | null };
}

/** Somebody holding a role in a group. */
export interface GroupRoleHolder {
  personId: string;
  /** trimmed and lower-cased, empty when Cevi.DB has none */
  email: string;
  /** as Cevi.DB stores them, still HTML-encoded; empty when missing */
  firstName: string;
  lastName: string;
  nickname: string;
  /** URL of the profile picture, or of Cevi.DB's placeholder; empty when missing */
  picture: string;
}

/**
 * The legacy `people.json` payload, read defensively: it is a frontend endpoint, so a
 * person without an e-mail, without roles or with an unexpected extra key is normal and
 * must not lose us the rest of the list.
 */
const PeopleJsonSchema = z.object({
  /** Hitobito pages long lists; absent or empty on the last page. */
  next_page_link: z.string().nullish(),
  people: z
    .array(
      z
        .object({
          id: z.union([z.string(), z.number()]).nullish(),
          email: z.string().nullish(),
          first_name: z.string().nullish(),
          last_name: z.string().nullish(),
          nickname: z.string().nullish(),
          picture: z.string().nullish(),
          links: z
            .object({ roles: z.array(z.union([z.string(), z.number()])).nullish() })
            .nullish(),
        })
        .loose(),
    )
    .nullish(),
  linked: z
    .object({
      roles: z
        .array(
          z
            .object({
              id: z.union([z.string(), z.number()]),
              role_class: z.string().nullish(),
            })
            .loose()
            .nullable(),
        )
        .nullish(),
    })
    .nullish(),
});

/** A role somebody holds in a group. */
export interface GroupRole {
  personId: number;
  roleName: string;
  roleClass: string;
}

/** JSON:API ids, which are strings there but numbers in the attributes that point to them. */
const ResourceId = z.coerce.number().int().positive();

const GroupLayerResponseSchema = z.object({
  data: z.object({
    id: ResourceId,
    attributes: z.object({ layer_group_id: ResourceId }),
  }),
});

/** Read strictly: a role that lost its person would otherwise count as a role that ended. */
const RolesResponseSchema = z.object({
  data: z.array(
    z.object({
      attributes: z.object({
        person_id: ResourceId,
        group_id: ResourceId,
        name: z.string(),
        type: z.string(),
      }),
    }),
  ),
  /** The people of the roles, on a request with `include=person`. */
  included: z
    .array(
      z.object({
        id: ResourceId,
        type: z.string(),
        attributes: z.object({
          email: z.string().nullish(),
          first_name: z.string().nullish(),
          last_name: z.string().nullish(),
          nickname: z.string().nullish(),
          picture: z.string().nullish(),
        }),
      }),
    )
    .nullish(),
  links: z.object({ next: z.string().nullish() }).nullish(),
});

type RolesPage = z.infer<typeof RolesResponseSchema>;

/** A safety stop for the lists of a group, far above any real group. */
const MAX_PAGES = 100;

/** Cevi.DB group ids are plain numbers. */
const GROUP_ID = /^\d+$/;

/**
 * Checks a group id before it becomes part of a path. The ids come from Cevi.DB's own answers
 * and from configuration, and a `../` in one would point an authenticated request elsewhere.
 */
const assertGroupId = (groupId: string): void => {
  if (!GROUP_ID.test(groupId)) {
    throw new Error(`Not a Cevi.DB group id: ${JSON.stringify(groupId)}`);
  }
};

export class GroupService {
  constructor(private readonly client: HitobitoClient) {}

  /** The name of one group, empty when Cevi.DB has none. */
  async getGroupName(groupId: string, signal?: AbortSignal): Promise<string> {
    assertGroupId(groupId);
    const response = await this.client.apiRequest<{ data?: { attributes?: { name?: string } } }>(
      'GET',
      `/api/groups/${groupId}`,
      signal === undefined ? {} : { signal },
    );
    return response.data?.attributes?.name ?? '';
  }

  /** The groups directly below a group, every page of them. */
  async listSubgroups(parentGroupId: string): Promise<GroupSummary[]> {
    assertGroupId(parentGroupId);
    const subgroups: GroupSummary[] = [];
    let nextUrl: string | undefined = '/api/groups';
    let isFirstPage = true;

    while (typeof nextUrl === 'string' && nextUrl !== '') {
      const response: GroupListResponse = await this.client.apiRequest<GroupListResponse>(
        'GET',
        nextUrl,
        isFirstPage
          ? { params: { 'filter[parent_id][eq]': parentGroupId, 'page[size]': '100' } }
          : {},
      );
      for (const group of response.data ?? []) {
        if (typeof group.id !== 'string') continue;
        assertGroupId(group.id);
        subgroups.push({ id: group.id, name: group.attributes?.name ?? '' });
      }
      nextUrl = response.links?.next ?? undefined;
      isFirstPage = false;
    }
    return subgroups;
  }

  /**
   * The people holding a role of the given class in a group itself, not in its subgroups.
   * Reads the legacy `people.json`, which answers a browser session also for groups outside the
   * layer of the API token.
   */
  async listPeopleWithRole(groupId: string, roleClass: string): Promise<GroupRoleHolder[]> {
    assertGroupId(groupId);
    const holders: GroupRoleHolder[] = [];
    let nextPage: string | undefined = `/groups/${groupId}/people.json`;
    for (let page = 0; nextPage !== undefined; page += 1) {
      if (page >= MAX_PAGES) {
        throw new Error(`The people of group ${groupId} span more than ${MAX_PAGES} pages`);
      }
      const parsed = await this.fetchPeoplePage(groupId, nextPage);

      // every page links the roles of its own people
      const roleIds = new Set(
        (parsed.linked?.roles ?? [])
          .filter((role) => role?.role_class === roleClass)
          .map((role) => String(role?.id)),
      );
      for (const person of parsed.people ?? []) {
        if (!(person.links?.roles ?? []).some((roleId) => roleIds.has(String(roleId)))) continue;
        holders.push({
          personId: person.id === null || person.id === undefined ? '' : String(person.id),
          email: (person.email ?? '').trim().toLowerCase(),
          firstName: person.first_name ?? '',
          lastName: person.last_name ?? '',
          nickname: person.nickname ?? '',
          picture: person.picture ?? '',
        });
      }

      const link = parsed.next_page_link ?? '';
      nextPage = link === '' ? undefined : link;
    }
    return holders;
  }

  /**
   * Every role held in a group itself, not in its subgroups, or `undefined` when the API token
   * may not see all of its people.
   */
  async listRoles(groupId: string): Promise<GroupRole[] | undefined> {
    if (!(await this.isInTokenLayer(groupId))) return undefined;

    const pages = await this.fetchRolePages(groupId);
    return pages.flatMap(({ data }) =>
      data.map(({ attributes }) => ({
        personId: attributes.person_id,
        roleName: attributes.name,
        roleClass: attributes.type,
      })),
    );
  }

  /**
   * The people holding a role of the given class in a group itself, not in its subgroups, read
   * with the API token alone. Throws for a group whose people the token may not all see.
   */
  async listRoleHolders(groupId: string, roleClass: string): Promise<GroupRoleHolder[]> {
    if (!(await this.isInTokenLayer(groupId))) {
      throw new Error(`The API token may not see all people of group ${groupId}`);
    }

    const pages = await this.fetchRolePages(groupId, {
      'filter[type]': roleClass,
      include: 'person',
    });
    const holders = new Map<number, GroupRoleHolder>();
    for (const { data, included } of pages) {
      // every page includes the people of its own roles
      const people = new Map(
        (included ?? [])
          .filter(({ type }) => type === 'people')
          .map(({ id, attributes }) => [id, attributes]),
      );
      for (const { attributes: role } of data) {
        if (role.type !== roleClass) {
          throw new Error(`Cevi.DB answered roles of another type for group ${groupId}`);
        }
        const person = people.get(role.person_id);
        if (person === undefined) {
          throw new Error(`Cevi.DB answered a role of group ${groupId} without its person`);
        }
        holders.set(role.person_id, {
          personId: String(role.person_id),
          email: (person.email ?? '').trim().toLowerCase(),
          firstName: person.first_name ?? '',
          lastName: person.last_name ?? '',
          nickname: person.nickname ?? '',
          picture: person.picture ?? '',
        });
      }
    }
    return [...holders.values()];
  }

  /**
   * Whether a group is in the layer whose people the API token may all see.
   *
   * `/api/roles` answers for any group, but leaves out whoever the token may not see without
   * saying so, so nothing may be read from it before this.
   */
  private async isInTokenLayer(groupId: string): Promise<boolean> {
    assertGroupId(groupId);
    const { tokenLayerId } = this.client.config;
    if (tokenLayerId === '') {
      throw new Error('CEVIDB_TOKEN_LAYER_ID is not set, so no role list can be trusted');
    }
    const parsed = GroupLayerResponseSchema.safeParse(
      await this.client.apiRequest<unknown>('GET', `/api/groups/${groupId}`),
    );
    if (!parsed.success || String(parsed.data.data.id) !== groupId) {
      throw new Error(`Cevi.DB answered the layer of group ${groupId} in an unexpected shape`);
    }
    return String(parsed.data.data.attributes.layer_group_id) === tokenLayerId;
  }

  /** Every page of `/api/roles` for one group. Ask `isInTokenLayer` first. */
  private async fetchRolePages(
    groupId: string,
    params: Record<string, string> = {},
  ): Promise<RolesPage[]> {
    const pages: RolesPage[] = [];
    let nextUrl: string | undefined = '/api/roles';
    while (nextUrl !== undefined) {
      if (pages.length >= MAX_PAGES) {
        throw new Error(`The roles of group ${groupId} span more than ${MAX_PAGES} pages`);
      }
      const parsed = RolesResponseSchema.safeParse(
        await this.client.apiRequest<unknown>(
          'GET',
          nextUrl,
          pages.length === 0
            ? {
                params: {
                  'filter[group_id][eq]': groupId,
                  ...params,
                  // without an order, a role could be missing between two pages
                  sort: 'id',
                  'page[size]': '100',
                },
              }
            : {},
        ),
      );
      if (
        !parsed.success ||
        parsed.data.data.some(({ attributes }) => String(attributes.group_id) !== groupId)
      ) {
        throw new Error(`Cevi.DB answered the roles of group ${groupId} in an unexpected shape`);
      }
      pages.push(parsed.data);
      const next: string = parsed.data.links?.next ?? '';
      nextUrl = next === '' ? undefined : next;
    }
    return pages;
  }

  /** One page of `people.json`; the client refuses a next-page link on another origin. */
  private async fetchPeoplePage(
    groupId: string,
    pathOrUrl: string,
  ): Promise<z.infer<typeof PeopleJsonSchema>> {
    const { response, body } = await this.client.frontendRequest('GET', pathOrUrl, {
      headers: {
        ...this.client.getFrontendHeaders(),
        'X-Token': this.client.config.apiToken,
      },
    });

    if (!response.ok) {
      throw new Error(
        `Failed to fetch the people of group ${groupId}: status ${String(response.status)}`,
      );
    }

    // An answer of another shape is an error, not an empty group: read as "nobody holds the
    // role", it would take a function or a reminder recipient away from everyone.
    const parsed = PeopleJsonSchema.safeParse(JSON.parse(body));
    if (!parsed.success) {
      throw new Error(`Cevi.DB answered the people of group ${groupId} in an unexpected shape`);
    }
    return parsed.data;
  }
}
