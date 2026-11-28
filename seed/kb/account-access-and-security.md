# Account Access & Security

Instructions for password resets, two-factor authentication (2FA), single sign-on (SSO), and account lockouts.

## Password Resets
- To reset your password, visit the login page and click "Forgot password?". Enter the email associated with your Brightly account.
- A secure password reset link will be dispatched immediately. Reset links expire after 15 minutes for your security.
- If you do not see the email within 2 minutes, check your spam/junk folder and ensure no corporate email firewall is blocking emails from brightly.demo.

## Two-Factor Authentication (2FA)
- Brightly supports time-based one-time password (TOTP) authenticators such as Google Authenticator, Authy, and 1Password.
- Enable 2FA under User Profile > Security > Enable 2FA. Scan the QR code and enter the 6-digit confirmation code.
- Download and securely save your Emergency Recovery Codes. Each code can be used once if you lose access to your authenticator device.
- If you lose your phone and have misplaced your recovery codes, you must contact Brightly Support. For security reasons, 2FA resets require manual identity verification that takes 24 to 48 hours.

## Account Lockouts
- For protection against brute-force attacks, accounts are locked for 30 minutes after 5 consecutive failed login attempts.
- You can wait 30 minutes for the automatic cooldown or initiate a password reset to unlock your account immediately.

## Single Sign-On (SSO)
- SAML 2.0 Single Sign-On (Okta, Azure AD, Google Workspace, OneLogin) is available exclusively on the Business Plan.
- Setup instructions and metadata endpoints can be configured in Workspace Settings > Security > SAML SSO.
