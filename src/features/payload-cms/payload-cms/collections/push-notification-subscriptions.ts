import { isFullAdmin } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import type { CollectionConfig } from 'payload';

export const PushNotificationSubscriptions: CollectionConfig = {
  slug: 'push-notification-subscriptions',

  labels: {
    singular: {
      en: 'Push Notification Subscription',
      de: 'Abonnement für Push-Benachrichtigungen',
      fr: 'Abonnement de notification push',
    },
    plural: {
      en: 'Push Notification Subscriptions',
      de: 'Abonnements für Push-Benachrichtigungen',
      fr: 'Abonnements de notification push',
    },
  },

  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: { en: 'Notifications', de: 'Benachrichtigungen', fr: 'Notifications' },
          fields: [
            {
              name: 'notifications',
              type: 'ui',
              admin: {
                components: {
                  Field:
                    '@/features/payload-cms/components/push-notification/push-notification-panel',
                },
                disableListColumn: true,
              },
            },
          ],
        },
        {
          label: { en: 'Subscription', de: 'Abonnement', fr: 'Abonnement' },
          fields: [
            {
              type: 'text',
              name: 'endpoint',
              label: { en: 'Endpoint', de: 'Endpunkt', fr: 'Point de terminaison' },
              required: false,
              // Looked up on every subscribe, renewal and pruned delivery.
              index: true,
              admin: {
                readOnly: true,
              },
            },
            {
              type: 'text',
              name: 'token',
              label: { en: 'Token', de: 'Token', fr: 'Jeton' },
              unique: true,
              required: false,
              admin: {
                readOnly: true,
              },
            },
            {
              type: 'group',
              name: 'keys',
              label: { en: 'Keys', de: 'Schlüssel', fr: 'Clés' },
              fields: [
                {
                  type: 'text',
                  name: 'p256dh',
                  required: false,
                  admin: {
                    readOnly: true,
                  },
                },
                {
                  type: 'text',
                  name: 'auth',
                  required: false,
                  admin: {
                    readOnly: true,
                  },
                },
              ],
            },
            {
              type: 'number',
              name: 'expirationTime',
              label: { en: 'Expiration time', de: 'Ablaufzeit', fr: "Date d'expiration" },
              required: false,
              admin: {
                readOnly: true,
              },
            },
            {
              type: 'text',
              name: 'userAgent',
              label: { en: 'User agent', de: 'User-Agent', fr: 'User-Agent' },
              required: false,
              admin: {
                readOnly: true,
              },
            },
          ],
        },
      ],
    },
    {
      name: 'user',
      label: { en: 'User', de: 'Benutzer', fr: 'Utilisateur' },
      relationTo: 'users',
      type: 'relationship',
      // Every push looks its recipients' devices up by user; without an index that read
      // scanned the whole collection once per chat message.
      index: true,
      admin: {
        position: 'sidebar',
      },
    },
    {
      type: 'select',
      name: 'platform',
      label: { en: 'Platform', de: 'Plattform', fr: 'Plateforme' },
      required: true,
      defaultValue: 'web',
      options: [
        { label: 'Web', value: 'web' },
        { label: 'iOS', value: 'ios' },
        { label: 'Android', value: 'android' },
      ],
      admin: {
        position: 'sidebar',
        readOnly: true,
      },
    },
    {
      type: 'date',
      name: 'lastUsedAt',
      label: { en: 'Last checked in', de: 'Zuletzt gemeldet', fr: 'Dernier signe de vie' },
      required: false,
      admin: {
        position: 'sidebar',
        readOnly: true,
        date: { pickerAppearance: 'dayAndTime' },
      },
    },
    {
      type: 'select',
      name: 'registrationSource',
      label: { en: 'Registered from', de: 'Registriert über', fr: 'Enregistré depuis' },
      required: false,
      options: [
        { label: '/entrypoint', value: '/entrypoint' },
        { label: '/app/settings', value: '/app/settings' },
        {
          label: {
            en: 'Restored on app start',
            de: 'Beim App-Start wiederhergestellt',
            fr: "Restauré au démarrage de l'app",
          },
          value: 'restored',
        },
      ],
      admin: {
        position: 'sidebar',
        readOnly: true,
        description: {
          en: 'Where the web subscription was last stored. Restored: the browser had lost its subscription with the permission still granted, and the app subscribed it again on start.',
          de: 'Wo das Web-Abonnement zuletzt gespeichert wurde. Wiederhergestellt: Der Browser hatte sein Abonnement bei erteilter Berechtigung verloren, und die App hat es beim Start neu abgeschlossen.',
          fr: "Où l'abonnement web a été enregistré en dernier. Restauré : le navigateur avait perdu son abonnement alors que l'autorisation était accordée, et l'app l'a renouvelé au démarrage.",
        },
      },
    },
    {
      type: 'checkbox',
      name: 'rendersChatNotifications',
      label: {
        en: 'App draws chat notifications',
        de: 'App zeichnet Chat-Benachrichtigungen',
        fr: "L'app dessine les notifications de chat",
      },
      defaultValue: false,
      admin: {
        position: 'sidebar',
        readOnly: true,
        description: {
          en: 'Reported by the Android app when it registers. Chat messages then reach it as data, and the app lists them per chat.',
          de: 'Meldet die Android-App bei der Registrierung. Chat-Nachrichten erreichen sie dann als Daten, und die App listet sie pro Chat auf.',
          fr: "Signalé par l'app Android lors de l'enregistrement. Les messages de chat lui parviennent alors sous forme de données, et l'app les liste par chat.",
        },
      },
    },
    {
      type: 'checkbox',
      name: 'notificationsEnabled',
      label: {
        en: 'Notifications on in the phone settings',
        de: 'Benachrichtigungen in den Handy-Einstellungen an',
        fr: 'Notifications activées dans les réglages du téléphone',
      },
      defaultValue: true,
      admin: {
        position: 'sidebar',
        readOnly: true,
        description: {
          en: 'Reported by the app on every start. While they are off, nothing is sent to this device; the subscription stays and is used again as soon as they are turned back on. Empty on devices that registered before the app reported it: those count as on.',
          de: 'Meldet die App bei jedem Start. Solange sie aus sind, wird an dieses Gerät nichts gesendet; das Abonnement bleibt und gilt wieder, sobald sie eingeschaltet werden. Leer bei Geräten, die sich angemeldet haben, bevor die App es meldete: Diese gelten als eingeschaltet.',
          fr: "Signalé par l'app à chaque démarrage. Tant qu'elles sont désactivées, rien n'est envoyé à cet appareil ; l'abonnement reste et sert à nouveau dès qu'elles sont réactivées. Vide pour les appareils enregistrés avant que l'app ne le signale : ils comptent comme activés.",
        },
      },
    },
    {
      type: 'text',
      name: 'deviceId',
      label: { en: 'Device ID', de: 'Geräte-ID', fr: "ID de l'appareil" },
      required: false,
      index: true,
      admin: {
        position: 'sidebar',
        readOnly: true,
      },
    },
  ],

  admin: {
    // An admin reaches the devices through the person, in the push tab of a user, and opens
    // one from there. The rules below still decide who may read them at all.
    hidden: true,
    group: AdminPanelDashboardGroups.AppOperations.label,
    groupBy: true,
    /** this is broken with our localized versions */
    disableCopyToLocale: true,
    hideAPIURL: true,
    defaultColumns: ['id', 'user', 'platform', 'updatedAt'],
  },
  access: {
    read: isFullAdmin,
    create: () => false, // disable creating subscriptions
    update: () => false, // disable update for subscriptions
    delete: isFullAdmin,
  },
};
