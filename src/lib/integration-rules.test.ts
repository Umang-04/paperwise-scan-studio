import { describe, it, expect } from 'vitest';
import { cloudPath, validateCloudPdf, relevantPassages } from './cloud-rules';
import { validateSignup } from './auth-rules';
describe('Private cloud rules',()=>{
 it('scopes each PDF path to its owner and document',()=>expect(cloudPath('owner-a','document-b')).toBe('owner-a/document-b/document.pdf'));
 it('rejects files above the configured 25 MB limit',()=>expect(()=>validateCloudPdf(new Blob([new Uint8Array(25*1024*1024+1)],{type:'application/pdf'}))).toThrow('25 MB'));
 it('rejects unsupported file types',()=>expect(()=>validateCloudPdf(new Blob(['image'],{type:'image/png'}))).toThrow('Only PDF'));
 it('retrieves a relevant passage from beyond the initial context',()=>{const text='Unrelated material. '.repeat(3000)+'Invoice total is 780 rupees.';expect(relevantPassages(text,'invoice total')).toContain('780 rupees');});
});
describe('Signup rules',()=>{
 it('requires matching passwords',()=>expect(()=>validateSignup('password123','different',true)).toThrow('do not match'));
 it('requires Terms and Privacy acceptance',()=>expect(()=>validateSignup('password123','password123',false)).toThrow('Accept'));
 it('requires at least eight characters',()=>expect(()=>validateSignup('short','short',true)).toThrow('8 characters'));
});
