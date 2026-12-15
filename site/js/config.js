/* Settings Finlay fills in. Leave a value empty ('') and that feature quietly does nothing
   (or shows a "coming soon" note), so the site always works.

   GOATCOUNTER: the site code from goatcounter.com (free, no cookies, no personal data).
     If your dashboard is https://overhead.goatcounter.com, the code is 'overhead'.
   CONTACT_EMAIL: the project address that forwards to your University account.
   REVIEW_FORM: a Google Form for reviews. `action` is the form's address with /viewform
     replaced by /formResponse; `rating` and `comment` are the entry IDs of its two questions
     (e.g. 'entry.123456789'). Send Claude the form link and it can fill these in. */
window.SITE_CONFIG = {
  GOATCOUNTER: 'overhead',
  CONTACT_EMAIL: 'contactus@whatsoverhead.co.uk',
  REVIEW_FORM: { action: '', rating: '', comment: '', heard: '' }
};
