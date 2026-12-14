# Moderation

Moderators handle reports on the site, at `/moderation` (linked from their Profile page). Nothing
notifies you about new reports, so look regularly.

## Become a moderator

Moderators are added by hand in the [Firebase console](https://console.firebase.google.com/), so
nobody can appoint themselves.

1. Sign in on the site with the account, and verify its email address. Google accounts already are.
2. In the console, open **Authentication → Users** and copy the account's **User UID**.
3. Open **Firestore Database** and choose **Start collection** (or open `moderators` if it exists).
   Collection ID: `moderators`. Document ID: the User UID. The document needs no fields; if the
   console asks for one, add `name` with any text.
4. Reload the site. Profile now has a **Moderation** button.

Delete the document to take the role away.

## What moderators can do

On `/moderation`:

- **Nothing wrong** closes the reports about a build or comment and leaves it alone.
- **Remove build** takes it off the site, stops it from being shared again and closes its reports. The
  author keeps their private copy. They could copy it and share that, which is when to block them.
- **Delete comment** removes one comment. Replies to it stay.
- **Block player** takes down everything they shared and all their comments. They can't share, comment,
  like, or change their public name, but can still use the builder. Moderators can't be blocked.
- **Remove name** takes away an offensive public name. Nobody can use it again, and the player can
  choose another. Until then their builds and comments say "an unknown player".
- **Allow again** undoes a block. Removed builds and comments don't come back by themselves; the author has to
  share them again.

On a shared build's page, the moderator bar can remove the build, its author's name or the author. Each
comment has **Delete** and, under **Moderate**, the same for its writer. The bar also has:

- **Pick build** shows a "Moderators' pick" badge and lists it under that filter. The pick goes away
  when the author updates the shared build, because it was for the version you saw.

To give a removed name back, delete its document in `usernames` in the Firebase console.
