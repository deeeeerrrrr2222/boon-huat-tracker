/**
 * Helper utilities for interacting with Gmail API
 */

export interface EmailPayload {
  to: string;
  subject: string;
  body: string;
}

/**
 * Encodes a plain RFC2822 email message to base64url format required by Gmail API.
 */
function encodeEmailToRaw(to: string, subject: string, body: string): string {
  const mimeLines = [
    `To: ${to}`,
    'Content-Type: text/plain; charset=utf-8',
    'MIME-Version: 1.0',
    `Subject: ${subject}`,
    '',
    body
  ];
  const str = mimeLines.join('\r\n');

  // UTF-8 string to base64url
  return btoa(unescape(encodeURIComponent(str)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Sends an email using Gmail REST API.
 */
export async function sendGmail(
  accessToken: string,
  payload: EmailPayload
): Promise<{ id: string; threadId: string }> {
  const raw = encodeEmailToRaw(payload.to, payload.subject, payload.body);

  const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ raw })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      `Gmail API Error (${response.status}): ${
        errorData.error?.message || response.statusText
      }`
    );
  }

  return await response.json();
}
