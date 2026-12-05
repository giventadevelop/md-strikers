'use client';

import { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Mail, Phone, Send } from 'lucide-react';
import {
  CONTACT_FORM_TEXT,
  firstContactFormError,
  submitContactForm,
  validateContactForm,
} from '@adwiise/site-features/contact-form';

/**
 * Public contact email — POST /api/proxy/contact-form-email (rules shared via @adwiise/site-features/contact-form).
 * Backend: POST /api/contact-form-email/send with tenantId injected by proxy.
 * The inbox is sales@giventa.com. emailType CONTACT also sends a copy to the address entered on the form.
 */
const SALES_INBOX = 'sales@giventa.com';

/** Log prefix / tag — filter CloudWatch or browser console with this string. */
const CONTACT_FORM_LOG_TAG = '[FcUnitedContactForm]';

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
    if (isSubmitting) return;

    // Checks, wording and payload: @adwiise/site-features/contact-form
    const values = {
      name: formData.full_name,
      email: formData.email_address,
      phone: formData.phone_number,
      message: formData.feedback,
      consent,
    };
    const invalid = firstContactFormError(validateContactForm(values));
    if (invalid) {
      setSubmitStatus('error');
      setSubmitMessage(invalid);
      return;
    }

    setIsSubmitting(true);
    setSubmitStatus('idle');
    setSubmitMessage('');

    try {
      const result = await submitContactForm(values, { toEmail: SALES_INBOX });
      if (result.ok) {
        setSubmitStatus('success');
        setSubmitMessage(CONTACT_FORM_TEXT.sent);
        setFormData({ full_name: '', email_address: '', phone_number: '', feedback: '' });
        setConsent(false);
        setTimeout(() => {
          setSubmitStatus('idle');
          setSubmitMessage('');
        }, 8000);
      } else {
        console.error(CONTACT_FORM_LOG_TAG, 'Contact send failed (full detail for support / logs)', {
          tag: 'fc-united-contact-form',
          technicalDetail: result.detail,
          httpStatus: result.status,
          responseBody: result.body,
        });
        setSubmitStatus('error');
        setSubmitMessage(CONTACT_FORM_TEXT.sendFailed);
        setTimeout(() => {
          setSubmitStatus('idle');
          setSubmitMessage('');
        }, 12000);
      }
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
