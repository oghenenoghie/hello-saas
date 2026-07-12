export async function sendInviteEmail({
  to,
  orgName,
  inviteUrl,
}: {
  to: string;
  orgName: string;
  inviteUrl: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    console.log(`[email] RESEND_API_KEY not set — invite link for ${to}: ${inviteUrl}`);
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.RESEND_FROM_EMAIL ?? "Helio <onboarding@resend.dev>",
      to,
      subject: `You've been invited to join ${orgName} on Helio`,
      html: `<p>You've been invited to join <strong>${orgName}</strong> on Helio.</p><p><a href="${inviteUrl}">Accept invite</a></p>`,
    }),
  });

  if (!res.ok) {
    throw new Error(`Failed to send invite email: ${res.status} ${await res.text()}`);
  }
}
