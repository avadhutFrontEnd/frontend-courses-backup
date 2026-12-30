# Testing

Same theme: test what the user sees, and know what is worth testing.

Chapters: [40](../40-testing-fundamentals-what-why-and-how.md), [41](../41-react-testing-library-practical-guide.md), [42](../42-mocking-api-calls-hooks-context.md)

---

## Discussion: What do you test in a React app? (Must know)

**Ask:** What do you test in a React app?

**Answer:**

I test what the user can see and do. A test should answer questions such as whether an error message appears after a failed login. It should not check the name of a state variable, because that can change without affecting the user.

Most of my tests would be component and integration tests, because they check several parts together and are still fast. For pure logic, such as a price calculation, I write small unit tests. For the most important flows, such as login and checkout, I add a few end-to-end tests in a real browser.

I also pay attention to the cases that are easily forgotten: the request fails, the list is empty, or the response is slow.

---

## Coding: Test a form (Must know)

**Ask:** Write a test for the login form from [15-forms-and-validation.md](15-forms-and-validation.md).

**Answer:**

```jsx
test("sends the values and shows an error when login fails", async () => {
  const user = userEvent.setup();
  const onLogin = vi.fn().mockRejectedValue(new Error("401"));
  render(<LoginForm onLogin={onLogin} />);

  await user.type(screen.getByLabelText(/email/i), "asha@example.com");
  await user.type(screen.getByLabelText(/password/i), "wrong-password");
  await user.click(screen.getByRole("button", { name: /sign in/i }));

  expect(onLogin).toHaveBeenCalledWith({
    email: "asha@example.com",
    password: "wrong-password",
  });
  expect(await screen.findByRole("alert")).toHaveTextContent(/wrong email/i);
});
```

The test fills in the form in the same way as a user. It finds the inputs by their labels and the button by its name, and it uses `userEvent` to type and click. The login function is a mock that rejects, so I can check the failure case.

Afterwards I verify two things: the function received the correct values, and an error message appears. I use `findByRole` for the message because it appears asynchronously, and this query waits for it.

The test does not know how the form works internally. If I rewrite it with React Hook Form later, the same test still protects me.

---

## Discussion: getBy, queryBy, findBy (Must know)

**Ask:** What is the difference between `getBy`, `queryBy`, and `findBy`?

**Answer:**

| | Not found | Waits? | Use for |
| --- | --- | --- | --- |
| `getBy` | Throws | No | It should be there now |
| `queryBy` | Returns `null` | No | It should **not** be there |
| `findBy` | Rejects after a timeout | Yes | It appears later |

I use `getBy` when the element should already be on the page. If it is missing, the test fails immediately with a helpful message. I use `queryBy` only to check that something is not there, because it returns `null` and does not throw an error. I use `findBy` when the element appears later, for example after a request.

For the selection itself, I prefer the role, then the label, and then the visible text, because this is how users and screen readers find elements. A test ID is my last option.

---

## Discussion: fireEvent vs userEvent (Must know)

**Ask:** Why is `userEvent` usually better than `fireEvent`?

**Answer:**

`fireEvent` triggers exactly one event, for example a click. In a real browser, a user causes a whole series of events. When somebody types a letter, the input receives focus, and then key down, input, and key up events follow.

`userEvent` simulates this complete behaviour. It also respects the state of the page, so it does not click a button that is disabled. A test with `userEvent` is therefore closer to reality and finds more bugs.

All of its functions are asynchronous, so each call needs an `await`. I would use `fireEvent` only for special events that `userEvent` does not support, such as scrolling.

---

## Discussion: How do you mock an API? (Must know)

**Ask:** How do you test a component that loads data from an API?

**Answer:**

I would use Mock Service Worker. It intercepts the request at the network level and returns the response that I have defined. The component, the API client, and the error handling all run exactly as they do in production.

If I replaced `fetch` or our API module with a mock, that code would not be tested at all. A wrong URL or a missing check of the status code would remain unnoticed.

I define normal responses for all tests and override them in a single test when I want to check a failure, for example a status of 500. After each test, I reset the handlers, so the tests do not influence each other.

---

## Discussion: What is a flaky test, and how do you fix it? (Likely)

**Ask:** What is a flaky test, and how do you fix it?

**Answer:**

A flaky test sometimes passes and sometimes fails although the code has not changed. This is dangerous, because the team gets used to ignoring failures.

The most common cause is timing. An `await` is missing, or the test waits a fixed number of milliseconds and the machine is slower than expected. Other causes are data shared between tests and code that depends on the current date or time zone.

I would run the test many times to reproduce the failure, and then remove the cause. For timing problems, I wait for a visible result with `findBy` and not for a fixed time. Repeating a failed test automatically only hides the problem.

---

## Coding: Test a debounced search (Likely)

**Ask:** How do you test it without really waiting?

**Answer:**

```jsx
test("waits before it updates", () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(({ value }) => useDebounce(value, 300), {
    initialProps: { value: "r" },
  });

  rerender({ value: "react" });
  expect(result.current).toBe("r");

  act(() => vi.advanceTimersByTime(300));
  expect(result.current).toBe("react");
  vi.useRealTimers();
});
```

I use fake timers, so the test controls the time itself. After the value changes, I first check that the hook still returns the old value. Then I move the clock forward by 300 milliseconds and check that the new value has arrived. The test finishes immediately and gives the same result on every machine.

The call that advances the time is wrapped in `act`, because it causes a state update, and React has to process it before I check the result.

If I combine fake timers with `userEvent`, I have to pass `advanceTimers` to its setup. Otherwise, it waits for a timer that never moves, and the test hangs.

---

## Discussion: Is 100% coverage a good goal? (Likely)

**Ask:** Is 100% coverage a good goal?

**Answer:**

I would not use it as a goal. Coverage only tells me which lines were executed during the tests. It does not tell me whether anybody checked the result. A test without a single assertion can produce high coverage.

If a team has to reach 100 percent, it usually writes many tests for trivial code, and these tests make later changes slower.

Coverage is useful in the other direction. It shows me important code that is not tested at all. I would want thorough tests for payments and permissions, and I would accept fewer tests for a simple static page.

---

## Discussion: Snapshot tests (Bonus)

**Ask:** What do you think about snapshot tests?

**Answer:**

A snapshot test saves the output of a component and fails when the output changes. This sounds practical, but with large components it fails after every small change in the design. Developers then update the snapshot without really looking at it, and the test no longer protects anything.

A snapshot also does not explain what is important. A test that says "an error message appears" is much clearer.

I would use small snapshots for output that is supposed to stay exactly the same, such as the result of a formatting function.
