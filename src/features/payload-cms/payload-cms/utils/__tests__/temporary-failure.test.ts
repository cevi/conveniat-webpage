import { mailErrorText } from '@/features/payload-cms/payload-cms/utils/mail-error-for-log';
import { temporaryFailureOf } from '@/features/payload-cms/payload-cms/utils/temporary-failure';

const failure = (fields: Record<string, unknown>): Error =>
  Object.assign(new Error('failed'), fields);
const refused = (address: string): Error =>
  Object.assign(new Error(`connect ECONNREFUSED ${address}:587`), { syscall: 'connect' });

describe('temporaryFailureOf', () => {
  // the shapes nodemailer gives its errors
  it.each([
    ['server', 'an unknown host', { code: 'EDNS', command: 'CONN' }],
    ['server', 'no connection', { code: 'ESOCKET', syscall: 'connect', command: 'CONN' }],
    ['server', 'a slow connection', { code: 'ETIMEDOUT', timeoutType: 'CONNECT_TIMEOUT' }],
    ['server', 'no greeting', { code: 'ETIMEDOUT', timeoutType: 'GREETING_TIMEOUT' }],
    ['server', 'no answer to TLS', { code: 'ETIMEDOUT', timeoutType: 'UPGRADE_TIMEOUT' }],
    ['server', 'a busy server', { responseCode: 421, command: 'RCPT TO' }],
    ['server', 'a login put off', { responseCode: 454, command: 'AUTH PLAIN' }],
    ['server', 'a sender put off', { responseCode: 451, command: 'MAIL FROM' }],
    ['mail', 'a recipient put off', { responseCode: 450, command: 'RCPT TO' }],
    ['mail', 'a text put off', { responseCode: 451, command: 'DATA' }],
    [undefined, 'an unknown recipient', { responseCode: 550, command: 'RCPT TO' }],
    [undefined, 'a wrong password', { responseCode: 535, command: 'AUTH PLAIN' }],
    [undefined, 'silence while sending', { code: 'ETIMEDOUT', timeoutType: 'SOCKET_TIMEOUT' }],
    [undefined, 'a closed connection', { code: 'ECONNECTION', command: 'CONN' }],
    [undefined, 'a reset connection', { code: 'ESOCKET', syscall: 'read', command: 'CONN' }],
  ])('is %s for %s', (expected, _name, fields) => {
    expect(temporaryFailureOf(failure(fields))).toBe(expected);
  });

  it('waits when no address of the server could be reached, and says which', () => {
    // Node leaves the message of this error empty
    // eslint-disable-next-line unicorn/error-message
    const error = new AggregateError([refused('::1'), refused('127.0.0.1')], '');

    expect(temporaryFailureOf(error)).toBe('server');
    expect(mailErrorText(error)).toBe(
      'connect ECONNREFUSED ::1:587; connect ECONNREFUSED 127.0.0.1:587',
    );
  });
});
