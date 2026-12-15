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
  // Form "whatsOverHead.co.uk": the 'informed' answers must match the form's options exactly
  REVIEW_FORM: {
    action: 'https://docs.google.com/forms/d/e/1FAIpQLSf2ikxvdGwAPqHlwy5RkYPqsdzJm0L7Jz8Uon8rkAVMruZ-nQ/formResponse',
    informed: 'entry.529553743',   // Do you feel more informed since visiting (Yes definitely / Somewhat / No Definitely Not)
    rating: 'entry.992191297',     // Rate the Site, 1 to 5
    comment: 'entry.494231480',    // Leave a review
    heard: 'entry.708272762'       // How did you hear about us?
  }
};
