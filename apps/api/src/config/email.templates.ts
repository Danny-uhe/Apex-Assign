/**
 * Email HTML templates for ApexAssign.
 *
 * All templates use a shared base layout for consistent branding.
 * Plain-text versions are included for email clients that don't render HTML.
 */

// ─── Shared base layout ────────────────────────────────────────────────────

function baseLayout(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 16px;">
    <tr>
      <td align="center">
        <!-- Card -->
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">

          <!-- Header -->
          <tr>
            <td style="background:#ea580c;padding:32px 40px;">
              <p style="margin:0;font-size:22px;font-weight:700;color:#ffffff;letter-spacing:-0.3px;">
                ApexAssign
              </p>
              <p style="margin:4px 0 0;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#ffedd5;">
                Workspace
              </p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px;">
              ${body}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#f8fafc;padding:24px 40px;border-top:1px solid #e2e8f0;">
              <p style="margin:0;font-size:12px;color:#94a3b8;text-align:center;">
                This email was sent by ApexAssign &middot; Your team workspace<br/>
                If you didn't expect this email, you can safely ignore it.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function ctaButton(href: string, text: string): string {
  return `
    <table cellpadding="0" cellspacing="0" style="margin:28px 0;">
      <tr>
        <td style="border-radius:10px;background:#ea580c;">
          <a href="${href}"
             style="display:inline-block;padding:14px 32px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">
            ${text}
          </a>
        </td>
      </tr>
    </table>`;
}

function fallbackLink(href: string): string {
  return `<p style="font-size:13px;color:#94a3b8;word-break:break-all;margin-top:8px;">
    Or copy this link: <span style="color:#ea580c;">${href}</span>
  </p>`;
}

function expiryNote(text: string): string {
  return `<p style="font-size:13px;color:#f59e0b;margin-top:16px;">
    ⏱ ${text}
  </p>`;
}

function escapeHtml(value: string): string {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

// ─── Template 1 — Invite ───────────────────────────────────────────────────

export interface InviteEmailData {
  inviteeName:  string;
  inviterName:  string;
  orgName:      string;
  role:         "admin" | "member";
  inviteUrl:    string;
  expiresInDays: number;
}

export function buildInviteEmail(data: InviteEmailData) {
  const roleLabel = data.role === "admin" ? "Admin" : "Member";
  const isDefaultBrand = data.orgName.trim().toLowerCase() === "apexassign";
  const orgPhraseHtml = isDefaultBrand
    ? `<strong style="color:#0f172a;">ApexAssign</strong>`
    : `<strong style="color:#0f172a;">${escapeHtml(data.orgName)}</strong> on ApexAssign`;
  const orgPhraseText = isDefaultBrand ? "ApexAssign" : `${data.orgName} on ApexAssign`;

  const body = `
    <h1 style="margin:0 0 8px;font-size:24px;font-weight:700;color:#0f172a;">
      You've been invited! 🎉
    </h1>
    <p style="margin:0 0 24px;font-size:15px;color:#475569;line-height:1.6;">
      <strong style="color:#0f172a;">${escapeHtml(data.inviterName)}</strong> has invited you to join
      ${orgPhraseHtml} as a
      <strong style="color:#ea580c;">${roleLabel}</strong>.
    </p>

    <p style="margin:0;font-size:15px;color:#475569;">
      Click below to set up your account and start collaborating:
    </p>

    ${ctaButton(data.inviteUrl, "Accept Invitation")}
    ${expiryNote(`This invitation expires in ${data.expiresInDays} days.`)}
    ${fallbackLink(data.inviteUrl)}
  `;

  const html = baseLayout("You've been invited to ApexAssign", body);
  const text = [
    `Hi ${data.inviteeName},`,
    ``,
    `${data.inviterName} has invited you to join ${orgPhraseText} as a ${roleLabel}.`,
    ``,
    `Click the link below to accept:`,
    data.inviteUrl,
    ``,
    `This invitation expires in ${data.expiresInDays} days.`,
    ``,
    `If you weren't expecting this, ignore this email.`,
  ].join("\n");

  return {
    subject: `${data.inviterName} invited you to join ${orgPhraseText}`,
    html,
    text,
  };
}

// ─── Template 2 — Password Reset ──────────────────────────────────────────

export interface PasswordResetEmailData {
  userName:   string;
  resetUrl:   string;
  expiresInMinutes: number;
}

export function buildPasswordResetEmail(data: PasswordResetEmailData) {
  const body = `
    <h1 style="margin:0 0 8px;font-size:24px;font-weight:700;color:#0f172a;">
      Reset your password
    </h1>
    <p style="margin:0 0 24px;font-size:15px;color:#475569;line-height:1.6;">
      Hi <strong style="color:#0f172a;">${escapeHtml(data.userName)}</strong>, someone requested a
      password reset for your ApexAssign account. Click below to set a new password.
    </p>

    ${ctaButton(data.resetUrl, "Reset Password")}
    ${expiryNote(`This link expires in ${data.expiresInMinutes} minutes.`)}
    ${fallbackLink(data.resetUrl)}

    <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0;" />
    <p style="font-size:13px;color:#94a3b8;margin:0;">
      If you didn't request a password reset, you can safely ignore this email.
      Your password will not change.
    </p>
  `;

  const html = baseLayout("Reset your ApexAssign password", body);
  const text = [
    `Hi ${data.userName},`,
    ``,
    `Someone requested a password reset for your ApexAssign account.`,
    ``,
    `Click the link below to reset your password:`,
    data.resetUrl,
    ``,
    `This link expires in ${data.expiresInMinutes} minutes.`,
    ``,
    `If you didn't request this, ignore this email. Your password won't change.`,
  ].join("\n");

  return {
    subject: "Reset your ApexAssign password",
    html,
    text,
  };
}

// ─── Template 3 — Welcome (after accepting invite) ────────────────────────

export interface WelcomeEmailData {
  userName: string;
  orgName:  string;
  loginUrl: string;
}

export function buildWelcomeEmail(data: WelcomeEmailData) {
  const isDefaultBrand = data.orgName.trim().toLowerCase() === "apexassign";
  const orgPhrase = isDefaultBrand ? "ApexAssign" : `${data.orgName} on ApexAssign`;

  const body = `
    <h1 style="margin:0 0 8px;font-size:24px;font-weight:700;color:#0f172a;">
      Welcome to ${escapeHtml(data.orgName)}! 👋
    </h1>
    <p style="margin:0 0 24px;font-size:15px;color:#475569;line-height:1.6;">
      Hi <strong style="color:#0f172a;">${escapeHtml(data.userName)}</strong>, your ApexAssign account
      is ready. You can now log in and start collaborating with your team.
    </p>

    ${ctaButton(data.loginUrl, "Go to Dashboard")}
  `;

  const html = baseLayout(`Welcome to ${escapeHtml(orgPhrase)}`, body);
  const text = [
    `Welcome to ${orgPhrase}, ${data.userName}!`,
    ``,
    `Your account is ready. Log in here:`,
    data.loginUrl,
  ].join("\n");

  return {
    subject: `Welcome to ${orgPhrase}`,
    html,
    text,
  };
}

export interface NewMessageEmailData {
  recipientName: string;
  senderName: string;
  projectName: string;
  replyUrl: string;
}

export function buildNewMessageEmail(data: NewMessageEmailData) {
  const recipientName = escapeHtml(data.recipientName);
  const senderName = escapeHtml(data.senderName);
  const projectName = escapeHtml(data.projectName);
  const replyUrl = escapeHtml(data.replyUrl);

  const body = `
    <h1 style="margin:0 0 8px;font-size:24px;font-weight:700;color:#0f172a;">
      You have a new message
    </h1>
    <p style="margin:0 0 24px;font-size:15px;color:#475569;line-height:1.6;">
      Hi <strong style="color:#0f172a;">${recipientName}</strong>,
      <strong style="color:#0f172a;">${senderName}</strong> sent you a message
      in <strong style="color:#ea580c;">${projectName}</strong>.
    </p>
    <p style="margin:0;font-size:15px;color:#475569;">
      Sign in to ApexAssign to read the message and reply.
    </p>
    ${ctaButton(replyUrl, "Open conversation")}
    ${fallbackLink(replyUrl)}
  `;

  return {
    subject: `${data.senderName} sent you a message`,
    html: baseLayout("You have a new message", body),
    text: [
      `Hi ${data.recipientName},`,
      ``,
      `${data.senderName} sent you a message in ${data.projectName}.`,
      `Sign in to ApexAssign to read the message and reply:`,
      data.replyUrl,
    ].join("\n"),
  };
}

export interface TaskReminderEmailData {
  recipientName: string;
  taskTitle: string;
  dueLabel?: string;
  tasksUrl: string;
}

export function buildTaskReminderEmail(data: TaskReminderEmailData) {
  const recipientName = escapeHtml(data.recipientName);
  const taskTitle = escapeHtml(data.taskTitle);
  const dueLabel = data.dueLabel ? escapeHtml(data.dueLabel) : null;
  const tasksUrl = escapeHtml(data.tasksUrl);

  const body = `
    <h1 style="margin:0 0 8px;font-size:24px;font-weight:700;color:#0f172a;">
      Task Reminder ⏰
    </h1>
    <p style="margin:0 0 20px;font-size:15px;color:#475569;line-height:1.6;">
      Hi <strong style="color:#0f172a;">${recipientName}</strong>, this is a reminder for your task:
      <strong style="color:#ea580c;">${taskTitle}</strong>.
    </p>
    ${
      dueLabel
        ? `<p style="margin:0 0 20px;font-size:14px;color:#64748b;">Due: <strong>${dueLabel}</strong></p>`
        : ""
    }
    ${ctaButton(tasksUrl, "View My Tasks")}
    ${fallbackLink(tasksUrl)}
  `;

  return {
    subject: `Reminder: ${data.taskTitle}`,
    html: baseLayout(`Task Reminder: ${data.taskTitle}`, body),
    text: [
      `Hi ${data.recipientName},`,
      ``,
      `Reminder for your task: ${data.taskTitle}`,
      ...(data.dueLabel ? [`Due: ${data.dueLabel}`] : []),
      ``,
      `View your tasks:`,
      data.tasksUrl,
    ].join("\n"),
  };
}
