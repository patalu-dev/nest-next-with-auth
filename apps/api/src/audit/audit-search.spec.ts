import { buildAuditSearchText } from './audit-search';

describe('buildAuditSearchText', () => {
  it('collects user username from snapshot, changes and top-level', () => {
    expect(
      buildAuditSearchText('User', {
        snapshot: { username: 'Alice', password: 'secret-hash' },
      }),
    ).toBe('alice');

    expect(
      buildAuditSearchText('User', {
        changes: {
          username: { from: 'OldName', to: 'NewName' },
        },
      }),
    ).toBe('oldname newname');

    expect(buildAuditSearchText('User', { username: 'reset-user' })).toBe(
      'reset-user',
    );
  });

  it('does not include non-searchable or secret fields', () => {
    const search = buildAuditSearchText('User', {
      snapshot: {
        username: 'alice',
        email: 'alice@example.com',
        password: 'secret-hash',
        refreshToken: 'refresh-hash',
      },
    });

    expect(search).toBe('alice');
    expect(search).not.toContain('example.com');
    expect(search).not.toContain('secret');
  });

  it('maps role and permission fields', () => {
    expect(
      buildAuditSearchText('Role', {
        changes: { name: { from: 'editor', to: 'reviewer' } },
      }),
    ).toBe('editor reviewer');

    expect(
      buildAuditSearchText('Permission', {
        snapshot: {
          name: 'Read users',
          action: 'read',
          subject: 'User',
        },
      }),
    ).toBe('read users read user');
  });

  it('maps auth reason and is case-insensitive on subject', () => {
    expect(
      buildAuditSearchText('auth', { reason: 'invalid-credentials' }),
    ).toBe('invalid-credentials');
  });

  it('returns null for unknown subjects or empty details', () => {
    expect(buildAuditSearchText('Unknown', { username: 'alice' })).toBeNull();
    expect(buildAuditSearchText('User', null)).toBeNull();
    expect(buildAuditSearchText('User', {})).toBeNull();
  });
});
