import { describe, expect, it } from 'vitest';
import { parseEmails } from './community';

describe('parseEmails', () => {
  it('splits a pasted list, lower-cases and de-duplicates, and reports what is not an email', () => {
    expect(parseEmails(' Lina@Organization.test, omar@organization.test;\nlina@organization.test  bad-entry\n\n')).toEqual({ emails: ['lina@organization.test', 'omar@organization.test'], invalid: ['bad-entry'] });
  });
});
