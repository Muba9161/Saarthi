import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PlanTier, RoleName } from '@saarthi/shared';
import { ApiError, api } from '@/lib/api-client';
import { createServerChecks } from './server-checks';

const post = vi.spyOn(api, 'post');
const DRIVER = { role: RoleName.DRIVER } as const;

describe('server checks', () => {
  beforeEach(() => post.mockReset());

  it('asks once per answer, however it is written, and remembers the verdict', async () => {
    post.mockResolvedValue({ problems: { phone: 'Taken.' } });
    const checks = createServerChecks();

    const asking = checks.ask(['phone', 'firstName'], { phone: '9876543210' });
    expect(checks.stateOf('phone', { phone: '9876543210' })).toBe('checking');
    await Promise.all([asking, checks.ask(['phone'], { phone: '+91 98765 43210' })]);
    await checks.ask(['phone'], { phone: '9876543210' });

    expect(post).toHaveBeenCalledTimes(1);
    expect(checks.stateOf('phone', { phone: '9876543210' })).toBe('refused');
    expect(checks.problemWith('phone', { phone: '9876543210' })).toBe('Taken.');
    expect(checks.stateOf('phone', { phone: '9876543211' })).toBe('unknown');
  });

  it('never asks about an answer that is blank or malformed', async () => {
    const checks = createServerChecks();
    await checks.ask(['email', 'phone', 'fleetInviteCode'], {
      ...DRIVER,
      email: 'you@',
      phone: '98',
      fleetInviteCode: '  ',
    });
    expect(post).not.toHaveBeenCalled();
  });

  it('drops a driver’s refused fleet code once they are no longer a driver', async () => {
    post.mockResolvedValue({ problems: { fleetInviteCode: 'Not valid.' } });
    const checks = createServerChecks();
    await checks.ask(['fleetInviteCode'], { ...DRIVER, fleetInviteCode: 'sr-nope99' });

    expect(checks.problemWith('fleetInviteCode', { ...DRIVER, fleetInviteCode: 'SR-NOPE99' })).toBe(
      'Not valid.',
    );
    expect(
      checks.problemWith('fleetInviteCode', {
        role: RoleName.CUSTOMER,
        planTier: PlanTier.FREE,
        fleetInviteCode: 'SR-NOPE99',
      }),
    ).toBeUndefined();
  });

  it('lets an unanswered question pass, but not a server that is down', async () => {
    const checks = createServerChecks();
    const answers = { email: 'you@company.com' };

    post.mockRejectedValueOnce(new ApiError(429, 'RATE_LIMITED', 'Slow down.'));
    await expect(checks.ask(['email'], answers)).resolves.toBeUndefined();
    expect(checks.stateOf('email', answers)).toBe('unknown');

    post.mockRejectedValueOnce(new ApiError(500, 'NETWORK_ERROR', 'Not answering.'));
    await expect(checks.ask(['email'], answers)).rejects.toThrow('Not answering.');
  });
});
