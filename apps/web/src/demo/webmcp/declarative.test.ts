import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  annotateForms,
  DECLARATIVE_FORMS,
  watchDeclarativeForms,
} from './declarative';

const COMPANY_FORM = `
  <form aria-label="New company">
    <input aria-label="Company name" />
    <input aria-label="Domain" name="domain" />
    <button type="submit">Create</button>
  </form>`;

const SIGN_IN_FORM = `
  <form>
    <input id="email" type="email" name="email" />
    <button type="submit">Continue</button>
  </form>`;

function show(html: string): HTMLFormElement {
  document.body.innerHTML = html;
  const form = document.querySelector('form');
  if (!form) throw new Error('the fixture has no form');
  return form;
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('declarative WebMCP on the app forms', () => {
  it('names every form tool within what browsers accept', () => {
    const names = DECLARATIVE_FORMS.map((recipe) => recipe.toolName);
    expect(new Set(names).size).toBe(names.length);
    for (const recipe of DECLARATIVE_FORMS) {
      expect(recipe.toolName).toMatch(/^[a-z][a-z0-9_]{2,29}$/);
      expect(recipe.description.length).toBeLessThanOrEqual(500);
      for (const field of recipe.fields) {
        expect(field.description.length).toBeLessThanOrEqual(150);
      }
    }
  });

  it('turns a form on the page into a tool the person still submits', () => {
    const form = show(COMPANY_FORM);
    expect(annotateForms()).toEqual(['fill_new_company_form']);

    expect(form.getAttribute('toolname')).toBe('fill_new_company_form');
    expect(form.getAttribute('tooldescription')).toContain('New company');
    expect(form.hasAttribute('toolautosubmit')).toBe(false);

    const name = form.querySelector('input[aria-label="Company name"]');
    expect(name?.getAttribute('name')).toBe('company_name');
    expect(name?.getAttribute('toolparamdescription')).toContain(
      'company name'
    );
    // A second pass finds nothing new.
    expect(annotateForms()).toEqual([]);
  });

  it('keeps the name the app gave a field', () => {
    const form = show(SIGN_IN_FORM);
    annotateForms();
    expect(form.querySelector('#email')?.getAttribute('name')).toBe('email');
    expect(form.getAttribute('toolname')).toBe('fill_sign_in_email_form');
  });

  it('leaves a form alone while one of its fields is missing', () => {
    const form = show('<form aria-label="New company"></form>');
    expect(annotateForms()).toEqual([]);
    expect(form.hasAttribute('toolname')).toBe(false);
  });

  it('annotates forms as they appear and restores them when it stops', async () => {
    vi.useFakeTimers();
    const stop = watchDeclarativeForms();

    const form = show(COMPANY_FORM);
    // The observer's callback is a microtask; the scan follows after a pause.
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(400);
    expect(form.getAttribute('toolname')).toBe('fill_new_company_form');

    stop();
    const name = form.querySelector('input[aria-label="Company name"]');
    expect(form.hasAttribute('toolname')).toBe(false);
    expect(form.hasAttribute('tooldescription')).toBe(false);
    expect(name?.hasAttribute('name')).toBe(false);
    expect(name?.hasAttribute('toolparamdescription')).toBe(false);
    // The app's own name stays.
    expect(
      form.querySelector('input[aria-label="Domain"]')?.getAttribute('name')
    ).toBe('domain');
  });

  it("answers the agent once the person submitted a form the agent's call filled", () => {
    const stop = watchDeclarativeForms();
    const form = show(COMPANY_FORM);
    annotateForms();
    // The app keeps the page, as its own submit handler does.
    form.addEventListener('submit', (event) => event.preventDefault());

    const respondWith = vi.fn();
    const submit = new SubmitEvent('submit', {
      bubbles: true,
      cancelable: true,
    });
    Object.assign(submit, { agentInvoked: true, respondWith });
    form.dispatchEvent(submit);
    expect(respondWith).toHaveBeenCalledOnce();

    // A person's own submit is none of the agent's business.
    const own = new SubmitEvent('submit', { bubbles: true, cancelable: true });
    Object.assign(own, { agentInvoked: false, respondWith });
    form.dispatchEvent(own);
    expect(respondWith).toHaveBeenCalledOnce();
    stop();
  });
});
