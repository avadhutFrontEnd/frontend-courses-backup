---
title: "Build: Multi-Step Form with Validation"
source: https://www.geekyfrontend.in/learn/react-interview-kit/build-multi-step-form-with-validation
course: React Interview Kit
tags: [geeky-frontend, react-interview-kit]
---

# Build: Multi-Step Form with Validation

*2 min read · Updated 23 Apr 2026 Topic 55 of 62 Bookmark Mark done Problem · Topic 55 of 62*

**Source:** [https://www.geekyfrontend.in/learn/react-interview-kit/build-multi-step-form-with-validation](https://www.geekyfrontend.in/learn/react-interview-kit/build-multi-step-form-with-validation)

---

**Problem:** Build a 3-step registration form (personal info, address, review and submit) with field validation.

**What This Tests:** Multi-step state management, form validation, step navigation, controlled inputs.

```jsx
// Defined OUTSIDE the form. Inside, it would be a new component type on every
// render, so the input would remount and lose focus after each key press.
function Field({ name, label, type = 'text', value, error, onChange }) {
  return (
    <div>
      <label htmlFor={name}>{label}</label>
      <input
        id={name}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${name}-error` : undefined}
      />
      {error && <span id={`${name}-error`} style={{ color: 'red' }}>{error}</span>}
    </div>
  );
}

const STEPS = [
  {
    title: 'Personal Info',
    fields: [
      { name: 'name', label: 'Full Name' },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'password', label: 'Password', type: 'password' },
    ],
  },
  {
    title: 'Address',
    fields: [
      { name: 'street', label: 'Street' },
      { name: 'city', label: 'City' },
      { name: 'zip', label: 'ZIP Code' },
    ],
  },
  { title: 'Review', fields: [] },
];

const required = (label) => (value) => (value.trim() ? '' : `${label} is required`);

const VALIDATORS = {
  name: required('Name'),
  email: (value) => (/^\S+@\S+\.\S+$/.test(value) ? '' : 'Valid email required'),
  password: (value) => (value.length >= 8 ? '' : 'Min 8 characters'),
  street: required('Street'),
  city: required('City'),
  zip: required('ZIP'),
};

function MultiStepForm({ onSubmit }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [formData, setFormData] = useState({
    name: '', email: '', password: '', street: '', city: '', zip: '',
  });
  const [errors, setErrors] = useState({});

  const step = STEPS[stepIndex];
  const isLastStep = stepIndex === STEPS.length - 1;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    setErrors(prev => ({ ...prev, [name]: '' }));
  };

  // One submit handler for both Next and Submit, so Enter works on every step
  const handleSubmit = (e) => {
    e.preventDefault();

    const stepErrors = {};
    for (const { name } of step.fields) {
      const message = VALIDATORS[name](formData[name]);
      if (message) stepErrors[name] = message;
    }
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) return;

    if (isLastStep) onSubmit(formData);
    else setStepIndex(i => i + 1);
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <p>Step {stepIndex + 1} of {STEPS.length}</p>
      <h3>{step.title}</h3>

      {step.fields.map(field => (
        <Field
          key={field.name}
          {...field}
          value={formData[field.name]}
          error={errors[field.name]}
          onChange={handleChange}
        />
      ))}

      {isLastStep && (
        <>
          <p>Name: {formData.name}</p>
          <p>Email: {formData.email}</p>
          <p>Address: {formData.street}, {formData.city} {formData.zip}</p>
        </>
      )}

      {stepIndex > 0 && (
        <button type="button" onClick={() => setStepIndex(i => i - 1)}>Back</button>
      )}
      <button type="submit">{isLastStep ? 'Submit' : 'Next'}</button>
    </form>
  );
}
```

**Key Concepts:** Steps described as data, per-step validation, shared form state across steps, clearing errors on input change, a real `<form>` so Enter works, `Field` defined at the top level.

**What interviewers push on:**

- Why is `Field` outside? See the comment. This is one of the most common bugs in this round.
- Why `type="button"` on Back? A button inside a form submits by default.
- Extension: save a draft to `sessionStorage` (never the password), warn before leaving with unsaved changes, or keep the step in the URL.

---

## Learn More

- [React Hook Form react-hook-form.com](https://react-hook-form.com)
- [Sharing State Between Components react.dev](https://react.dev/learn/sharing-state-between-components)
- [Create a multi-step form in React YouTube](https://www.youtube.com/watch?v=bdeQMFdf-hE)
- [Multi-step form with validation YouTube](https://www.youtube.com/watch?v=FqThW74O0fQ)
- [Multi-step form with react-hook-form YouTube](https://www.youtube.com/watch?v=Wlz2cy33bMU)
