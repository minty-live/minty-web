/**
 * Shown instead of the buttons when the viewer may not change the subscription. Only the
 * company's subscriber may (owner, 2026-11-13: its creator, or whoever it was handed to):
 * - someone else holds it - "Please contact the subscriber, Name (email), to manage your
 *   subscription." (the user, 2026-12-09), the email alone when they have no name on file;
 * - nobody is assigned yet - nobody may change it until someone is (`subscriberSet` false);
 * - the viewer holds it but is not an admin of the company - only admins can change modules.
 */

export const UNASSIGNED =
  "This entity's subscriber hasn't been set yet, so its subscription can't be changed for now.";

const LEAD = "Please contact the subscriber, ";
const TAIL = ", to manage your subscription.";

/** The sentence as plain text - what the notice reads, for the tests. */
export function contactSubscriber(name: string, email: string): string {
  const who = name.trim() ? `${name.trim()} (${email})` : email;
  return `${LEAD}${who}${TAIL}`;
}

export function ManagedByNotice({
  payer,
  subscriberSet = true,
}: {
  payer: { name: string; email: string } | null;
  /** False when nobody holds the subscription. Omitted (an older answer), it is set. */
  subscriberSet?: boolean;
}) {
  if (payer) {
    const name = payer.name.trim();
    const mail = (
      <a className="underline" href={`mailto:${payer.email}`}>
        {payer.email}
      </a>
    );
    return (
      <p className="text-sm text-[var(--ink-soft)]">
        {LEAD}
        {name ? (
          <>
            {name} ({mail})
          </>
        ) : (
          mail
        )}
        {TAIL}
      </p>
    );
  }
  return (
    <p className="text-sm text-[var(--ink-soft)]">
      {!subscriberSet ? UNASSIGNED : "Only admins can change modules."}
    </p>
  );
}
