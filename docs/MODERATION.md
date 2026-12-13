# Moderation

Until the moderator page exists (V0.2 part 3), reports are handled by hand in the
[Firebase console](https://console.firebase.google.com/) under **Firestore Database**. Changes made
there skip the security rules, so check the id before deleting anything.

## Read reports

Open the `reports` collection. Each document is named `<build id>_<reporter id>` and has a `reason`,
optional `details` and `status: "open"`. The build's page is `/community/<build id>`. Set `status`
to `closed` once you've dealt with it.

Nothing notifies you about new reports, so look regularly while builds can be shared.

## Remove a build

1. In `publishBlocks`, add a document whose id is the build id. It can be empty. This stops the
   author from sharing that build again.
2. Delete the document with that id in `published`. The page is gone immediately.

The author keeps their private saved build. They could save a copy and share that, which is when to
block the player.

## Block a player

1. Copy `authorId` from the build in `published`.
2. In `publishBlocks`, add a document with that id. They can't share or update builds, or change
   their public name. They can still use the builder and stop sharing their builds.
3. Delete their documents in `published` (filter by `authorId`).

Delete the `publishBlocks` document to undo a block.

## Remove an offensive name

Edit `displayName` in `profiles/<player id>`, and set `nameKey` to the same name in lower case. Then
create `usernames/<new name in lower case>` with a string field `uid` holding the player id, and
delete the old name's document in `usernames`. Shared pages show the new name straight away.
