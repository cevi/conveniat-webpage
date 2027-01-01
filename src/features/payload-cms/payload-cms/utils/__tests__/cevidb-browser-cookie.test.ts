import {
  findBrowserCookieProblem,
  readRememberedUntil,
} from '@/features/payload-cms/payload-cms/utils/cevidb-browser-cookie';

const header = (content: unknown): string =>
  `_session_id=abc; remember_person_token=${encodeURIComponent(`${btoa(JSON.stringify(content))}--5f2c`)}`;

describe('findBrowserCookieProblem', () => {
  it('accepts the full header of a browser signed in with "remember me"', () => {
    expect(
      findBrowserCookieProblem('lb=abc; _session_id=0123abcd; remember_person_token=xyz%3D%3D'),
    ).toBeUndefined();
  });

  it('rejects a single pasted value, which signs nobody in', () => {
    expect(findBrowserCookieProblem('0123abcd0123abcd0123abcd')).toBe('no-session');
    expect(findBrowserCookieProblem('remember_person_token=xyz')).toBe('no-session');
  });

  it('rejects a session without the remember token, which would end after 30 idle minutes', () => {
    expect(findBrowserCookieProblem('lb=abc; _session_id=0123abcd')).toBe('no-remember-token');
  });

  it('rejects a header that names the cookies but carries no value for them', () => {
    expect(findBrowserCookieProblem('_session_id; remember_person_token')).toBe('no-session');
    expect(findBrowserCookieProblem('_session_id=; remember_person_token=xyz')).toBe('no-session');
    expect(findBrowserCookieProblem('_session_id=abc; remember_person_token=')).toBe(
      'no-remember-token',
    );
  });

  it('rejects an empty field, which would delete the stored cookie', () => {
    expect(findBrowserCookieProblem('')).toBe('no-session');
    expect(findBrowserCookieProblem([])).toBe('no-session');
  });
});

describe('readRememberedUntil', () => {
  it('reads the end of "remember me" that Rails signed into the cookie', () => {
    const exp = '2027-01-15T13:06:51.519Z';
    expect(
      readRememberedUntil(
        header({ _rails: { message: 'W10=', exp, pur: 'cookie.remember_person_token' } }),
      ),
    ).toEqual(new Date(exp));
  });

  it('knows nothing of a cookie written in another way', () => {
    expect(readRememberedUntil(header([[1], 'token', '1798808811.5']))).toBeUndefined();
    expect(readRememberedUntil(header({ _rails: { message: 'W10=' } }))).toBeUndefined();
    expect(readRememberedUntil('_session_id=abc; remember_person_token=%E0%A4%A')).toBeUndefined();
    expect(readRememberedUntil('')).toBeUndefined();
  });
});
