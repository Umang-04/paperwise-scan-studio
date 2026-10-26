export function validateSignup(password: string, confirm: string, accepted: boolean) {
 if(password.length < 8) throw new Error('Use a password of at least 8 characters.');
 if(password !== confirm) throw new Error('Passwords do not match.');
 if(!accepted) throw new Error('Accept the Terms and Privacy Policy to continue.');
}
