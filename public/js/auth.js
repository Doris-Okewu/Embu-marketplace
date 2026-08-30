// Drives both login.html and signup.html. Which one is decided by whether
// the page has a #name field (only the signup form does).

const submitBtn = document.getElementById('submit');
const isSignup = Boolean(document.getElementById('name'));

function value(id) {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
}

// The role is a pair of radio cards on signup, and absent on login.
function roleValue() {
  const picked = document.querySelector('input[name="role"]:checked');
  return picked ? picked.value : 'farmer';
}

// The server validates everything; this only catches the empty-field case so
// the user is not sent on a round trip to be told they left something blank.
// The first offending field is focused, which is where the fix has to happen.
const required = isSignup
  ? ['name', 'email', 'phone', 'location', 'password']
  : ['email', 'password'];

function labelFor(id) {
  return document.querySelector(`label[for="${id}"]`)?.textContent.trim() || id;
}

// The same three rules the server applies, checked here first so the answer
// arrives as the user leaves the field rather than after a round trip. The
// server still decides: this only saves the trip, it does not replace the
// check, because anything can post to the API without loading this page.
function fieldProblem(id) {
  const raw = value(id);
  if (!raw) return `${labelFor(id)} is still empty.`;

  if (id === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw)) {
    return 'That does not look like an email address.';
  }
  if (id === 'phone' && isSignup && !/^(\+?234|0)\d{10}$/.test(raw.replace(/[\s()\-.]/g, ''))) {
    return 'Enter a Nigerian mobile number, for example 08031234567.';
  }
  if (id === 'password' && isSignup && raw.length < 6) {
    return 'Use a password of at least 6 characters.';
  }
  return null;
}

// Returns the id of the first field with a problem, after marking every one
// that has one. Marking them all means a user who got two things wrong is told
// about both at once instead of one per attempt.
function markProblems() {
  let firstBad = null;
  for (const id of required) {
    const problem = fieldProblem(id);
    if (problem) {
      setFieldError(id, problem);
      if (!firstBad) firstBad = id;
    } else {
      clearFieldError(id);
    }
  }
  return firstBad;
}

async function handleSubmit() {
  hideFlash('flash');

  const bad = markProblems();
  if (bad) {
    document.getElementById(bad)?.focus();
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = isSignup ? 'Creating account…' : 'Logging in…';

  const url = isSignup ? '/api/auth/signup' : '/api/auth/login';
  const body = isSignup
    ? {
        name: value('name'),
        email: value('email'),
        phone: value('phone'),
        location: value('location'),
        password: value('password'),
        role: roleValue(),
      }
    : { email: value('email'), password: value('password') };

  try {
    const { user } = await api(url, { method: 'POST', body });
    // The greeting belongs on the page being arrived at, not on this one,
    // which is about to be replaced.
    handover(isSignup
      ? `Welcome, ${user.name.split(' ')[0]}. Your account is ready.`
      : `Signed in as ${user.name.split(' ')[0]}.`);
    // Farmers go straight to their dashboard; buyers go back to the board.
    window.location.href = user.role === 'farmer' ? '/dashboard.html' : '/index.html';
  } catch (err) {
    showFlash('flash', err.message);
    // The server knows things this form cannot, such as whether an email is
    // already taken. Put its answer on the field it is about.
    if (/email/i.test(err.message)) setFieldError('email', err.message);
    if (/password/i.test(err.message) && isSignup) setFieldError('password', err.message);
    if (/phone|mobile number/i.test(err.message)) setFieldError('phone', err.message);
    submitBtn.disabled = false;
    submitBtn.textContent = isSignup ? 'Create account' : 'Log in';
  }
}

submitBtn.addEventListener('click', handleSubmit);

// Enter submits from any field on the form. Typing clears that field's error,
// and leaving a field re-checks just that one, so the user is corrected where
// they are rather than only when they press the button.
document.querySelectorAll('.input').forEach(input => {
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') handleSubmit();
  });
  input.addEventListener('input', () => clearFieldError(input.id));
  input.addEventListener('blur', () => {
    if (!required.includes(input.id) || !value(input.id)) return;
    const problem = fieldProblem(input.id);
    if (problem) setFieldError(input.id, problem);
  });
});

loadSession();
