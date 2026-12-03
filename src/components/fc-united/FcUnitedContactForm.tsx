'use client';

import { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Mail, Phone, Send } from 'lucide-react';

/**
 * Public contact email — POST /api/proxy/contact-form-email.
 * Backend: POST /api/contact-form-email/send with tenantId injected by proxy.
 * The inbox is sales@giventa.com. emailType CONTACT also sends a copy to the address entered on the form.
 */
const SALES_INBOX = 'sales@giventa.com';

/** Log prefix / tag — filter CloudWatch or browser console with this string. */
const CONTACT_FORM_LOG_TAG = '[FcUnitedContactForm]';

/** Shown when the API or network fails; full detail is only in console / monitoring. */
const FRIENDLY_SEND_FAILED =
  "We couldn't deliver your message just now. Please try again in a few minutes, or email us using the address on this page.";

/** Backend may return HTTP 200 with `{ success: false, error: "..." }` (e.g. batch job failed). */
function parseContactApiFailure(data: unknown): { failed: boolean; technicalDetail: string } {
  if (!data || typeof data !== 'object') return { failed: false, technicalDetail: '' };
  const d = data as { success?: boolean; error?: string; message?: string };
  if (d.success === false) {
    const raw =
      typeof d.error === 'string' && d.error.trim()
        ? d.error.trim()
        : typeof d.message === 'string' && d.message.trim()
          ? d.message.trim()
          : '';
    return { failed: true, technicalDetail: raw || '(success=false, no error string)' };
  }
  if (d.success !== true && typeof d.error === 'string' && d.error.trim()) {
    return { failed: true, technicalDetail: d.error.trim() };
  }
  return { failed: false, technicalDetail: '' };
}

export function FcUnitedContactForm() {
  const [formData, setFormData] = useState({
    full_name: '',
    email_address: '',
    phone_number: '',
    feedback: '',
  });
  const [consent, setConsent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [submitMessage, setSubmitMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const name = formData.full_name.trim();
    const email = formData.email_address.trim();
    const message = formData.feedback.trim();

    if (!name || name.length < 2) {
      setSubmitStatus('error');
      setSubmitMessage('Please enter your name (at least 2 characters).');
      return;
    }
    if (!email) {
      setSubmitStatus('error');
      setSubmitMessage('Please enter your email address.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setSubmitStatus('error');
      setSubmitMessage('Please enter a valid email address.');
      return;
    }
    if (!message || message.length < 10) {
      setSubmitStatus('error');
      setSubmitMessage('Please enter a message (at least 10 characters).');
      return;
    }
    if (!consent) {
      setSubmitStatus('error');
      setSubmitMessage('Please agree to data collection to submit.');
      return;
    }

    setIsSubmitting(true);
    setSubmitStatus('idle');
    setSubmitMessage('');

    const [firstName, ...restNameParts] = name.split(' ');
    const lastName = restNameParts.join(' ').trim() || 'N/A';
    const messageBody = formData.phone_number.trim()
      ? `${message}\n\nPhone: ${formData.phone_number.trim()}`
      : message;

    const payload = {
      firstName,
      lastName,
      messageBody,
      fromEmail: email,
      senderEmail: email,
      toEmail: SALES_INBOX,
      emailType: 'CONTACT',
    };

    try {
      const response = await fetch('/api/proxy/contact-form-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));

      const { failed: bodyFailed, technicalDetail: bodyTechnical } = parseContactApiFailure(data);
      const httpFailed = !response.ok;
      const extraError =
        !bodyFailed && httpFailed && typeof (data as { error?: string })?.error === 'string'
          ? (data as { error: string }).error
          : !bodyFailed && httpFailed && typeof (data as { message?: string })?.message === 'string'
            ? (data as { message: string }).message
            : '';

      if (response.ok && !bodyFailed) {
        setSubmitStatus('success');
        setSubmitMessage('Thank you for your message! We will get back to you soon.');
        setFormData({ full_name: '', email_address: '', phone_number: '', feedback: '' });
        setConsent(false);
        setTimeout(() => {
          setSubmitStatus('idle');
          setSubmitMessage('');
        }, 8000);
      } else {
        const technicalDetail =
          [bodyTechnical, extraError, httpFailed ? `HTTP ${response.status}` : '']
            .filter(Boolean)
            .join(' | ') || 'unknown failure';

        console.error(CONTACT_FORM_LOG_TAG, 'Contact send failed (full detail for support / logs)', {
          tag: 'fc-united-contact-form',
          technicalDetail,
          httpStatus: response.status,
          responseOk: response.ok,
          responseBody: data,
        });

        setSubmitStatus('error');
        setSubmitMessage(FRIENDLY_SEND_FAILED);
        setTimeout(() => {
          setSubmitStatus('idle');
          setSubmitMessage('');
        }, 12000);
      }
    } catch (err) {
      console.error(CONTACT_FORM_LOG_TAG, 'Contact send exception (network / client)', {
        tag: 'fc-united-contact-form',
        error: err,
      });
      setSubmitStatus('error');
      setSubmitMessage(FRIENDLY_SEND_FAILED);
      setTimeout(() => {
        setSubmitStatus('idle');
        setSubmitMessage('');
      }, 12000);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="md-contact-form" autoComplete="off">
      <div className="md-contact-form__row">
        <label>
          <span>Name *</span>
          <input
            type="text"
            name="full_name"
            placeholder="name *"
            value={formData.full_name}
            onChange={(e) => setFormData((p) => ({ ...p, full_name: e.target.value }))}
          />
        </label>
        <label>
          <span>Email *</span>
          <span className="md-contact-input-icon">
            <Mail aria-hidden />
            <input
              type="email"
              name="email_address"
              placeholder="email *"
              value={formData.email_address}
              onChange={(e) => setFormData((p) => ({ ...p, email_address: e.target.value }))}
            />
          </span>
        </label>
      </div>
      <label>
        <span>Phone</span>
        <span className="md-contact-input-icon">
          <Phone aria-hidden />
          <input
            type="tel"
            name="phone_number"
            placeholder="phone (optional)"
            value={formData.phone_number}
            onChange={(e) => setFormData((p) => ({ ...p, phone_number: e.target.value }))}
          />
        </span>
      </label>
      <label>
        <span>Message *</span>
        <textarea
          name="feedback"
          placeholder="message *"
          rows={6}
          value={formData.feedback}
          onChange={(e) => setFormData((p) => ({ ...p, feedback: e.target.value }))}
        />
      </label>
      <label className="md-contact-form__consent">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        <span>I agree that my submitted data is being collected and stored (required).</span>
      </label>
      {submitMessage ? (
        <div
          className={submitStatus === 'success' ? 'md-contact-note is-ok' : 'md-contact-note is-err'}
          role={submitStatus === 'success' ? 'status' : 'alert'}
        >
          {submitStatus === 'success' ? <CheckCircle2 aria-hidden /> : <AlertCircle aria-hidden />}
          <div>
            <strong className="md-contact-note__title">
              {submitStatus === 'success' ? 'Message sent' : 'Please check the form'}
            </strong>
            <p>{submitMessage}</p>
          </div>
        </div>
      ) : null}
      <button type="submit" disabled={isSubmitting}>
        {isSubmitting ? <Loader2 className="md-contact-spin" aria-hidden /> : <Send aria-hidden />}
        {isSubmitting ? 'Sending...' : 'Send Your Message'}
      </button>
    </form>
  );
}
