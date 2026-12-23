import { useAuth } from '../../../auth/AuthContext';

/**
 * Role-aware helpers for workflow screens. Mechanics may only act on job cards
 * assigned to them (the API enforces the same rule; this keeps the UI honest).
 */
export function useActor() {
  const { user, can } = useAuth();
  const profile = user as unknown as { role?: string; mechanic?: { id: string } | null; name?: string } | null;
  const role = profile?.role ?? '';
  const mechanicId = profile?.mechanic?.id ?? null;
  const isMechanic = role === 'MECHANIC';
  const ownsJob = (job: { mechanicId?: string | null }) =>
    !isMechanic || (!!mechanicId && job.mechanicId === mechanicId);
  return { can, role, mechanicId, isMechanic, ownsJob, userName: profile?.name ?? '' };
}
