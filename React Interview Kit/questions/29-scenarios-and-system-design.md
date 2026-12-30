# Scenarios and Frontend System Design

Same theme: open questions with no single right answer. They want your order of thinking.

Chapters: [43](../43-scenario-this-react-app-is-slow-how-do-you-fix-it.md), [44](../44-scenario-design-the-component-architecture-for-this-feature.md), [45](../45-scenario-how-do-you-manage-state-in-a-large-react-app.md)

**A simple structure for any design question:**

1. **Requirements:** Ask who will use it, how much data there is, which devices matter, and what is most important.
2. **Components:** Describe the main parts of the interface.
3. **Data:** Explain what comes from the API and what it looks like.
4. **State:** Say what is kept locally, what belongs in the URL, and what comes from the server.
5. **Problems:** Talk about speed, errors, weak connections, and accessibility.
6. **Trade-offs:** Explain what you decided against, and why.

---

## Discussion: Design a news feed (Must know)

**Ask:** How would you design a news feed like the one in a social network?

**Answer:**

I would first ask how many posts a user typically sees, whether the feed has to update live, and whether it contains images or videos.

For the API, I would use cursor pagination, because new posts arrive while the user is scrolling, and page numbers would cause duplicates. In the frontend, `useInfiniteQuery` loads the next page shortly before the end is reached. As the list grows, I would virtualize it, so only the visible posts are in the DOM. Images get fixed dimensions, so the content does not jump.

If new posts arrive, I would not insert them directly, because the user would lose their place. A button such as "3 new posts" lets them decide. Likes are updated optimistically and undone if the request fails.

When the user opens a post and returns, the feed should be at the same position. The cached pages make this possible.

---

## Discussion: Design an autocomplete (Must know)

**Ask:** How would you design a search field with suggestions?

**Answer:**

In the frontend, I would wait about 300 milliseconds after the last key press and require a minimum number of characters. Every new search cancels the previous request, so old results cannot appear. Results are cached for each search text, which means that deleting a letter shows the earlier results immediately.

The component must be usable with the keyboard and with a screen reader, so I would follow the combobox pattern or use a proven library. It also needs clear states for loading, no results, and errors.

On the server, I would use a search index, return only about ten results, and limit the number of requests. For very common searches, an additional cache makes sense.

The complete code is in [26-machine-coding.md](26-machine-coding.md).

---

## Discussion: Design a chat app (Likely)

**Ask:** How would you design a chat application?

**Answer:**

I would use a WebSocket for new messages and normal HTTP requests for the history, which is loaded in pages with a cursor.

When the user sends a message, it appears immediately with the status "sending". The client creates an ID for it. If the connection breaks and the message is sent again, the server recognises the ID and does not store it twice. The server decides on the final order, because the clocks of the devices can differ.

After a reconnection, the client asks for all messages after the last one it received. The number of unread messages is stored on the server, so all devices of a user show the same number.

In the interface, I would virtualize long conversations. The list should only scroll down automatically if the user is already at the bottom, because otherwise it would interrupt them while they read older messages.

---

## Discussion: Design a dashboard with 20 charts (Must know)

**Ask:** How would you design a dashboard that shows 20 charts?

**Answer:**

I would treat each chart as an independent unit with its own request, its own loading state, and its own Error Boundary. One slow or broken chart then does not affect the others.

The charts at the top of the page are loaded first, and the rest are loaded when the user scrolls down. The chart library is large, so I would load it separately from the main bundle. The date range and the filters are stored in the URL and are part of every query key. A change then updates all charts, and the view can be shared.

The server should prepare the data. It makes no sense to send 100,000 rows to the browser in order to draw 30 bars.

For updates, I would first ask how current the data has to be. A refresh every minute is often enough, and it can pause while the tab is in the background.

---

## Discussion: Design a collaborative editor (Bonus)

**Ask:** How would you design an editor in which several people can write at the same time?

**Answer:**

The difficult part is that two people can change the same text at the same time, and nobody's work may be lost. Simply saving the latest version does not work, because the second person would overwrite the first.

I would use a library based on CRDTs, such as Yjs. This data structure can merge changes from several users, so that everybody ends up with the same document. It also works when somebody is offline for a while. I would not develop this myself, because it is a very complex field.

The changes are sent through a WebSocket. The server stores them, regularly saves a compact version of the document, and checks who may edit it. The cursors of the other users are sent separately and are not saved.

For simple fields, such as a title, the last change can win, because a conflict there is rare and easy to correct.

---

## Discussion: Design a component library (Likely)

**Ask:** How would you build a component library for several teams?

**Answer:**

I would begin with the design tokens, which means the colours, spacing, and font sizes. They are the common basis, and a dark theme or a new brand can later be added by changing them.

For complex components such as menus and dialogs, I would build on a headless library, because it already handles the keyboard and accessibility. The API of each component should be small and consistent. It has props such as `variant` and `size`, accepts all native attributes, and passes on the `ref`.

The components are documented in Storybook. Visual tests and accessibility tests run for each change.

Since several teams depend on it, I would use semantic versioning and explain every breaking change. I would start with the few components that are needed most and grow from there, because a library that nobody uses has no value.

---

## Discussion: The app has a 3 MB bundle (Must know)

**Ask:** The JavaScript bundle is 3 MB. How do you reduce it?

**Answer:**

I would first open a bundle analyzer to see what the 3 MB consist of. In many cases, a few large libraries are responsible for most of the size.

The first step is to split the code by route, so that users only download the page they open. Then I load heavy components, such as charts or an editor, only when they are needed. After that, I look at the individual libraries. Some can be replaced by a smaller one or by a browser function, and sometimes the same library is included in two versions.

I would compare the loading time before and after each step, because that is what users notice. Finally, I would add a size limit to the CI pipeline. Without it, the bundle slowly grows back to its old size.

---

## Discussion: Production is broken after your deploy (Must know)

**Ask:** Production is broken right after your deployment. What do you do?

**Answer:**

The first priority is that the application works again for the users. If the problem began with my deployment, I would go back to the previous version immediately and look for the cause afterwards. Trying to write a quick fix under pressure often makes the situation worse.

At the same time, I would inform the team about what is affected and what I am doing. I would also check whether wrong data was saved, because a rollback does not repair that.

When the situation is stable, I look at the errors and at the changes in the release. I fix the problem, add a test for it, and deploy again.

Afterwards, we should discuss what happened without blaming anybody. The useful question is which test, check, or alert would have found the problem earlier.

---

## Discussion: Move an old class or jQuery app to modern React (Likely)

**Ask:** How would you modernise an old jQuery or class component application?

**Answer:**

I would not rewrite everything at once. A complete rewrite takes much longer than planned, new features have to wait, and the old application contains many rules that nobody remembers.

I would replace it step by step. New pages are written in modern React, and the existing ones continue to run beside them. I would start with a small page that is not critical, so the team can test the approach and the deployment. Before replacing an old page, I would write tests that describe its current behaviour.

Old class components are a different case, because React still supports them. I would convert one only when I have to work on it anyway.

---

## Discussion: A teammate disagrees with your approach (Must know)

**Ask:** A teammate disagrees with your technical approach. How do you handle it?

**Answer:**

I would first try to understand the reasons. The other person may know a requirement or a risk that I have not seen, so I would ask questions before defending my own idea.

Then I would compare both options using criteria that we can check, such as effort, risk, performance, and how easily we can change the decision later. If we still do not agree, a short prototype is often more helpful than a long discussion.

If the team decides on the other solution, I support it fully. For a decision that can easily be reversed, it is better to move forward than to debate for days.

This is only the structure of an answer. In the interview, use a **real example of your own**.

---

## Discussion: You can't finish by the deadline (Must know)

**Ask:** You notice that you will not finish a feature on time. What do you do?

**Answer:**

I would say so as early as possible. If the team learns about it a week before the deadline, there are still several options. On the last day, there are none.

I would not only report the problem but also suggest solutions. We could release a smaller version first, move the date, or ask somebody for help with a specific part. I would explain what each option means, and then the product owner can decide.

I would try to reduce the scope and not the quality. If we skip the tests for a critical part such as payments, we will probably lose more time later than we save now.

---

## Discussion: How do you review a pull request? (Likely)

**Ask:** What do you look at when you review a pull request?

**Answer:**

I first read the description and the ticket, because I need to know what the change is supposed to do. Then I check whether the code does that and what happens in special cases, such as an empty list, a failed request, or a double click.

In React code, I look for Effects that are not necessary, missing cleanup functions, unstable keys, and whether everything can be used with the keyboard. I also check whether the tests cover the important behaviour.

In my comments, I make clear what has to be changed and what is only a suggestion, and I explain the reason. Formatting should be handled by tools. If something is well done, I say that too. For large changes, a short conversation is often better than thirty comments.
