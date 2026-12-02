import { transporter } from "../config/mailer.js";
import {
  buildInviteEmail,
  buildNewMessageEmail,
  buildPasswordResetEmail,
  buildTaskReminderEmail,
  buildWelcomeEmail,
} from "../config/email.templates.js";
import { env } from "../config/env.js";

// ── Job type definitions ───────────────────────────────────────────────────

export type EmailJobName =
  | "send-invite"
  | "send-password-reset"
  | "send-welcome"
  | "send-new-message"
  | "send-task-reminder";

export type EmailJobData =
  | {
      type: "send-invite";
      to: string;
      inviteeName: string;
      inviterName: string;
      orgName: string;
      role: "admin" | "member";
      token: string;
    }
  | {
      type: "send-password-reset";
      to: string;
      userName: string;
      token: string;
    }
  | {
      type: "send-welcome";
      to: string;
      userName: string;
      orgName: string;
    }
  | {
      type: "send-new-message";
      to: string;
      recipientName: string;
      senderName: string;
      projectName: string;
      replyUrl: string;
    }
  | {
      type: "send-task-reminder";
      to: string;
      recipientName: string;
      taskTitle: string;
      dueLabel?: string;
      tasksUrl: string;
    };

/** Builds and sends any typed email payload directly via Nodemailer SMTP. */
export async function sendEmailDirectly(data: EmailJobData): Promise<void> {
  const frontendUrl = env.FRONTEND_URL.replace(/\/+$/, "");

  switch (data.type) {
    case "send-invite": {
      const inviteUrl = `${frontendUrl}/invite/${data.token}`;
      const email = buildInviteEmail({
        inviteeName: data.inviteeName,
        inviterName: data.inviterName,
        orgName: data.orgName,
        role: data.role,
        inviteUrl,
        expiresInDays: 7,
      });

      await transporter.sendMail({
        from: env.SMTP_FROM,
        to: data.to,
        subject: email.subject,
        html: email.html,
        text: email.text,
      });

      console.log(`[Email] ✅ Invite sent to ${data.to}`);
      break;
    }

    case "send-password-reset": {
      const resetUrl = `${frontendUrl}/reset-password/${data.token}`;
      const email = buildPasswordResetEmail({
        userName: data.userName,
        resetUrl,
        expiresInMinutes: 60,
      });

      await transporter.sendMail({
        from: env.SMTP_FROM,
        to: data.to,
        subject: email.subject,
        html: email.html,
        text: email.text,
      });

      console.log(`[Email] ✅ Password reset sent to ${data.to}`);
      break;
    }

    case "send-welcome": {
      const loginUrl = `${frontendUrl}/login`;
      const email = buildWelcomeEmail({
        userName: data.userName,
        orgName: data.orgName,
        loginUrl,
      });

      await transporter.sendMail({
        from: env.SMTP_FROM,
        to: data.to,
        subject: email.subject,
        html: email.html,
        text: email.text,
      });

      console.log(`[Email] ✅ Welcome email sent to ${data.to}`);
      break;
    }

    case "send-new-message": {
      const email = buildNewMessageEmail({
        recipientName: data.recipientName,
        senderName: data.senderName,
        projectName: data.projectName,
        replyUrl: data.replyUrl,
      });

      await transporter.sendMail({
        from: env.SMTP_FROM,
        to: data.to,
        subject: email.subject,
        html: email.html,
        text: email.text,
      });

      console.log(`[Email] ✅ New-message email sent to ${data.to}`);
      break;
    }

    case "send-task-reminder": {
      const email = buildTaskReminderEmail({
        recipientName: data.recipientName,
        taskTitle: data.taskTitle,
        dueLabel: data.dueLabel,
        tasksUrl: data.tasksUrl,
      });

      await transporter.sendMail({
        from: env.SMTP_FROM,
        to: data.to,
        subject: email.subject,
        html: email.html,
        text: email.text,
      });

      console.log(`[Email] ✅ Task-reminder email sent to ${data.to}`);
      break;
    }

    default: {
      const _exhaustive: never = data;
      throw new Error(`[Email] Unknown email type: ${JSON.stringify(_exhaustive)}`);
    }
  }
}
