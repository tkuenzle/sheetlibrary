# site-layout Specification

## Purpose

The frame shared by the site's pages: the shell with the navigation around the library's screens and the account page, and the top bar on the home page and a sheet.

## Requirements

### Requirement: Top bar
The home page, `/editor` and a sheet's pages SHALL show a top bar. It SHALL start with the name "Sheet Library" as a link to the home page, or to the library at `/sheets` once the visitor is signed in. On a sheet's play view it SHALL start with Back instead, and in edit mode with "Done". The top bar SHALL NOT show the song's title. The sign-in page SHALL show the site's name, linking to the home page, above its card instead.

#### Scenario: Going home from the editor
- **WHEN** a visitor on `/editor` clicks "Sheet Library" in the top bar
- **THEN** the home page opens

#### Scenario: Back to the library
- **WHEN** a signed-in person opens a sheet's address in a new tab and picks Back in the top bar
- **THEN** the library opens

#### Scenario: No title in the bar
- **WHEN** a signed-in person opens the sheet "Amazing Grace"
- **THEN** the top bar starts with Back, and neither "Sheet Library" nor "Amazing Grace" is in it

#### Scenario: Sign-in page
- **WHEN** a visitor opens the sign-in page
- **THEN** the page has no top bar, and "Sheet Library" above the sign-in card opens the home page

### Requirement: Account link in the top bar
The top bar on the home page and `/editor` SHALL show a "Sign in" link to the sign-in page when the visitor isn't signed in. When they are signed in, it SHALL show the first letter of their email, in upper case and in a circle, as a link named "Account" to their account page. The top bar on a sheet's pages SHALL show neither.

#### Scenario: Signed out
- **WHEN** a visitor who isn't signed in opens the home page
- **THEN** the top bar shows "Sign in", which opens the sign-in page

#### Scenario: Signed in
- **WHEN** ana@example.com, signed in, opens `/editor`
- **THEN** the top bar shows "A" as a link named "Account" to the account page, and no "Sign in"

#### Scenario: On a sheet
- **WHEN** ana@example.com, signed in, opens a sheet
- **THEN** the top bar shows no "Account" and no "Sign in"

### Requirement: Back on a sheet
On the play view, Back SHALL be an arrow named "Back". When the sheet was reached by a move inside the app, Back SHALL go back in the browser's history, so the page before shows as it was left, with its search and scroll. Otherwise, as after opening a link or a bookmark, Back SHALL open `/sheets`.

#### Scenario: Back to a search
- **WHEN** a person searches "grace" on `/sheets`, scrolls, opens "Amazing Grace" and picks Back
- **THEN** `/sheets` shows the results for "grace", scrolled where they were

#### Scenario: Opened from a link
- **WHEN** a person opens a sheet's address in a new tab and picks Back
- **THEN** `/sheets` opens

### Requirement: The shell
The screens at `/sheets`, `/collections`, `/collections/:id` and `/account` SHALL sit in one shell: the navigation and the screen's content. A move between them SHALL change only the content, without loading the page in full. The shell's screens SHALL NOT show the top bar.

#### Scenario: From Sheets to Collections
- **WHEN** a signed-in person on `/sheets` selects "Collections" in the navigation
- **THEN** `/collections` opens, and the navigation stays on screen

#### Scenario: No top bar
- **WHEN** a signed-in person opens `/account`
- **THEN** the page shows the navigation and no top bar

### Requirement: Navigation in the shell
The navigation SHALL link to "Sheets" at `/sheets` and "Collections" at `/collections`, and SHALL mark the one that is open. On a collection's page it SHALL mark that collection where the collections are listed, and "Collections" where they aren't.

#### Scenario: The open screen
- **WHEN** a person opens `/collections`
- **THEN** "Collections" is marked as the current page, and "Sheets" isn't

#### Scenario: A collection on a phone
- **WHEN** a person on a phone opens the collection "Christmas"
- **THEN** the bottom bar marks "Collections"

### Requirement: Rail on wide screens
In a window at least 1024px wide, the navigation SHALL be a rail at the left. It SHALL start with the site's name, as a link to `/sheets`, followed by the button "New sheet". Under "Collections" it SHALL list the person's collections A to Z, each with its name and how many sheets it holds, as a link to its page.

#### Scenario: Collections in the rail
- **WHEN** a person has "Christmas" with 14 sheets and "Campfire" with 21
- **THEN** the rail lists "Campfire" with 21, then "Christmas" with 14, under "Collections"

#### Scenario: A new collection
- **WHEN** a person makes the collection "Lullabies"
- **THEN** the rail lists "Lullabies", marked

#### Scenario: New sheet on another screen
- **WHEN** a person on the collection "Christmas", in a window 1280px wide, selects "New sheet" in the rail
- **THEN** the menu opens with "Write a new sheet", "From photos…", "From Ultimate Guitar…" and "From a recording…"

### Requirement: A long list of collections
When the collections don't fit the rail's height, their list SHALL scroll on its own. The site's name and the account SHALL stay in view.

#### Scenario: Forty collections
- **WHEN** a person with 40 collections scrolls the rail's list to its end
- **THEN** the site's name and the account are still in view

### Requirement: Rail with icons on middle screens
In a window from 641px to 1023px wide, the rail SHALL show icons for "Sheets", "Collections" and the account, each with its name under it. It SHALL start with a menu button named "Open navigation", followed by a square button with a plus, named "New sheet", that opens the same menu as on wide screens. The rail SHALL NOT list the collections or show the site's name.

#### Scenario: On a tablet
- **WHEN** a person opens `/sheets` in a window 800px wide
- **THEN** the rail shows "Open navigation", "New sheet", then "Sheets", "Collections" and "Account" with their icons, and the link "Collections" opens `/collections`

### Requirement: Opening the rail on middle screens
In a window from 641px to 1023px wide, "Open navigation" SHALL open the full rail over the dimmed page, as wide screens show it, with a "Close" button next to the site's name. It SHALL be modal: focus SHALL move into it, and the page behind it SHALL be inert. It SHALL slide in from the left, except with reduced motion.

#### Scenario: Opening a collection from the opened rail
- **WHEN** a person on `/sheets`, in a window 800px wide, selects "Open navigation" and then "Christmas"
- **THEN** the rail closes, and the collection "Christmas" opens

### Requirement: Closing the opened rail
The opened rail SHALL close when an entry is picked, on "Close", on Escape, on a tap on the dimmed page, and when the window becomes narrower than 641px or wider than 1023px. It SHALL also close when a way is picked from its "New sheet" menu, before that way's dialog or the new sheet opens. Unless an entry or a way was picked, focus SHALL go back to "Open navigation".

#### Scenario: Closing with Escape
- **WHEN** a person opens the rail in a window 800px wide and presses Escape
- **THEN** the rail closes, and focus is on "Open navigation"

#### Scenario: A way picked from the opened rail
- **WHEN** a person in a window 800px wide selects "Open navigation", then "New sheet", then "From photos…"
- **THEN** the rail closes, and the dialog "Import from photos" opens over the page

### Requirement: Bottom bar on phones
In a window up to 640px wide, the navigation SHALL be a bar at the bottom of the screen, with "Sheets" and "Collections", each with its icon and its name. The floating "New sheet" SHALL sit above the bar.

#### Scenario: On a phone
- **WHEN** a person on a phone opens `/sheets`
- **THEN** the bar at the bottom shows "Sheets", marked, and "Collections", and the button "New sheet" floats above it

### Requirement: New sheet floating on phones
In a window up to 640px wide, "New sheet" SHALL be one square button with a plus, floating above the bottom bar at the right, on every screen in the shell. It SHALL open the same four ways as in the rail. The empty library SHALL show its cards and no floating button.

#### Scenario: On Collections
- **WHEN** a person with collections opens `/collections` on a phone
- **THEN** the floating button is "New sheet", and it opens "Write a new sheet", "From photos…", "From Ultimate Guitar…" and "From a recording…"

#### Scenario: Empty library on a phone
- **WHEN** a person who has no sheets opens `/sheets` on a phone
- **THEN** the page shows the four cards and no floating button

### Requirement: Add buttons beside the heading
"New collection" on Collections and "Add sheets" on a collection SHALL sit beside their screen's heading at every width, and SHALL NOT float. With no collections, or in an empty collection, the button SHALL be in the empty state instead.

#### Scenario: On a collection on a phone
- **WHEN** a person opens the collection "Christmas", which holds 14 sheets, on a phone
- **THEN** "Add sheets" is beside the heading, and the floating button is "New sheet"

### Requirement: The "New sheet" menu on phones
On a phone, "New sheet" SHALL open its four ways as large buttons stacked above it, over the dimmed screen, and turn into a "Close" button while they are open. The ways SHALL rise above the button one after another, the nearest first, while the screen dims. Escape, "Close" and a tap on the dimmed screen SHALL close them, faster than they came in, with focus back on "New sheet".

#### Scenario: Opening the menu on a phone
- **WHEN** a person on a phone selects "New sheet"
- **THEN** "Write a new sheet", "From photos…", "From Ultimate Guitar…" and "From a recording…" show above the button over the dimmed screen, and the button reads "Close"

#### Scenario: The ways rise in turn
- **WHEN** a person on a phone selects "New sheet"
- **THEN** "From a recording…", nearest the button, starts to rise first, then "From Ultimate Guitar…", then "From photos…", then "Write a new sheet"

### Requirement: Account in the shell
The shell SHALL show the first letter of the person's email, in upper case and in a circle, as a link named "Account" to the account page. It SHALL sit at the bottom of the rail, and at the top right of the screen on phones, on the line of the heading. On the account page, it SHALL be marked as the current page.

#### Scenario: On a phone
- **WHEN** ana@example.com, signed in on a phone, opens `/sheets`
- **THEN** "A" shows at the top right, beside the heading "Sheets", as a link named "Account"

#### Scenario: On the account page
- **WHEN** a person opens `/account` on a wide screen
- **THEN** "Account" in the rail is marked as the current page, and "Sheets" and "Collections" aren't

### Requirement: Skip to content
The shell's first link SHALL be "Skip to content". It SHALL show only while it has focus, and SHALL move focus to the screen's content.

#### Scenario: Skipping the rail
- **WHEN** a person opens `/sheets`, presses Tab once and then Enter
- **THEN** focus is on the content, past the navigation

### Requirement: Focus follows the page
After a move to another page without a full load, focus SHALL be on that page's heading, and the page SHALL NOT scroll for it. A page that places focus itself SHALL keep it.

#### Scenario: Opening Collections
- **WHEN** a person on `/sheets` selects "Collections" in the navigation
- **THEN** focus is on the heading "Collections"

#### Scenario: Opening a sheet
- **WHEN** a person selects the row "Amazing Grace" on `/sheets`
- **THEN** focus is on the heading "Amazing Grace"

#### Scenario: A new sheet
- **WHEN** a person selects "New sheet", then "Write a new sheet"
- **THEN** focus is in the title field, with "Untitled" selected

#### Scenario: Going back
- **WHEN** a person scrolls down the list on `/sheets`, opens a sheet from a row and goes back
- **THEN** the list shows where it was scrolled to

### Requirement: Loading bar
While a move to another page without a full load takes more than 200ms, a thin bar SHALL show across the top of the window, the same on every page, until the new page shows. A move that is faster SHALL NOT show it. With reduced motion, the bar SHALL NOT slide.

#### Scenario: A slow move
- **WHEN** a person on `/sheets` selects "Collections" and the page takes two seconds to load
- **THEN** the bar shows at the top of the window until Collections shows

#### Scenario: A fast move
- **WHEN** a person selects "Collections" and the page loads in 100ms
- **THEN** no bar shows

### Requirement: Local waits keep their own sign
The loading bar SHALL NOT show while a wait belongs to one place on the page. A search on `/sheets` SHALL keep "Searching…" in the field and SHALL NOT show the bar.

#### Scenario: A slow search
- **WHEN** a person types "grace" on `/sheets` and the results take two seconds to arrive
- **THEN** the field says "Searching…" and no bar shows

### Requirement: Errors inside the frame
When a page can't be loaded, its content SHALL give way to a note, and the frame SHALL stay: in the shell, the navigation; on a sheet's pages, the top bar. When the server can't be reached, the note SHALL say "Can’t reach Sheet Library" and "Check your connection and try again."; otherwise "Something went wrong". The note SHALL offer "Try again", which loads the same address again.

#### Scenario: Offline in the shell
- **WHEN** a person without a connection selects the collection "Christmas" in the rail
- **THEN** the rail stays, with "Christmas" marked, and the content says "Can’t reach Sheet Library" with "Try again"

#### Scenario: Back online
- **WHEN** the connection is back and the person selects "Try again"
- **THEN** the collection "Christmas" shows

### Requirement: Page not found
An address that matches no page SHALL respond with a 404 status and show the site's name, the heading "Page not found" and "This address doesn’t lead to a page in Sheet Library." It SHALL link to "Go to your sheets" at `/sheets` when the visitor is signed in, and "Go to the home page" at `/` when not. The page SHALL ask search engines not to index it.

#### Scenario: A mistyped address
- **WHEN** a signed-in person opens `/shets`
- **THEN** the page says "Page not found", and "Go to your sheets" opens `/sheets`

#### Scenario: Signed out
- **WHEN** a visitor who isn't signed in opens `/shets`
- **THEN** the page links "Go to the home page" to `/`

### Requirement: Styled from the first frame
After a move to another page without a full load, the new page SHALL show with its styles from the first frame it is painted. A move SHALL NOT add or remove any of the page's stylesheets, so moving back is the same.

#### Scenario: From Sheets to a collection and back
- **WHEN** a person on a phone, on `/sheets`, opens the collection "Christmas" and then goes back
- **THEN** both pages show styled in every frame, and no row shows as a bare underlined link

### Requirement: The shell's screens fade
A move between Sheets, Collections and a collection SHALL fade the content from the old screen to the new one. The navigation SHALL stay still.

#### Scenario: From Sheets to Collections
- **WHEN** a person on `/sheets` selects "Collections" in the rail
- **THEN** the list fades into Collections, and the rail doesn't move

### Requirement: A sheet rises over the shell
Opening a sheet from a row SHALL raise the sheet over the screen it was opened from. The row's title SHALL move into the sheet's heading.

#### Scenario: Opening a sheet
- **WHEN** a person on `/sheets` selects the row "Amazing Grace"
- **THEN** the sheet rises over the list, and the title "Amazing Grace" moves from the row into the heading

### Requirement: Back drops the sheet
Leaving a sheet for a screen of the shell SHALL drop the sheet and show the screen under it, faster than the sheet rose. When the screen shows the sheet's row, the heading SHALL move back into the row's title. Back by the arrow and by the browser SHALL move the same way.

#### Scenario: The browser's back
- **WHEN** a person opens "Amazing Grace" from `/sheets` and presses the browser's back
- **THEN** the sheet drops, the list shows under it, and the heading moves back into the row "Amazing Grace"

### Requirement: Edit is a mode
A move between the play view and edit mode of the same sheet SHALL NOT slide or rise. The page SHALL fade briefly into the other mode, faster than a move between pages.

#### Scenario: From playing to editing
- **WHEN** the owner picks "Edit" on the play view
- **THEN** the play view fades briefly into edit mode, without sliding

#### Scenario: Done
- **WHEN** the owner picks "Done" in edit mode
- **THEN** edit mode fades briefly into the play view, without sliding

### Requirement: No move on top of the browser's
When the browser shows its own move for going back or forward, as when swiping back on an iPhone, the page SHALL change without a move of its own. It SHALL NOT wait for its data first: it SHALL show what it showed when it was left (see "Back shows the page as it was left" and "Back to Sheets"), and where data is still on its way, it SHALL show its bars at once.

#### Scenario: Swiping back
- **WHEN** a person on an iPhone opens a sheet from `/sheets` and swipes back from the edge
- **THEN** the list shows after the browser's swipe, without the sheet dropping again

#### Scenario: Swiping back to a slow list
- **WHEN** a person on an iPhone swipes back from a sheet to `/sheets`, and the list takes two seconds to arrive
- **THEN** the list replaces the sheet with its rows as soon as the swipe ends, with bars in "Recent"

### Requirement: No move after a long wait
When the new page's data takes longer than the loading bar waits before it shows, the page SHALL change without a move. This applies to pages without a skeleton.

#### Scenario: A slow answer
- **WHEN** a person on a slow connection selects "Edit" on a sheet, and edit mode takes a second to arrive
- **THEN** edit mode shows at once when it arrives, without a move

### Requirement: No move into the page that is open
A link to the page that is open SHALL NOT move.

#### Scenario: The page that is open
- **WHEN** a person on `/sheets` goes back from a sheet and then selects "Sheet Library"
- **THEN** Sheets shows again without a move

### Requirement: Every page change moves
A change from one page to another SHALL move by the kind of its two pages, whether a link, a button or the page itself starts it. A change that keeps the page and changes only its address, such as a search, a key or a capo, SHALL NOT move.

#### Scenario: A new sheet
- **WHEN** a person on `/sheets` picks "New sheet" and then "Write a new sheet"
- **THEN** the new sheet's edit mode rises over the list

#### Scenario: A search
- **WHEN** a person on `/sheets` types "grace" in the search field
- **THEN** the results show without a move

### Requirement: A skeleton while a page loads
On a move inside the app to Sheets, a collection, a sheet or the account page, the new page SHALL wait up to 150ms for its data, and arrive with it, without bars, if it comes in that time. Otherwise it SHALL show and move in, with bars inside the real row's frame, at the real row's height, where data is still on its way. When the data arrives, it SHALL take the bars' place without anything around it shifting. A page loaded in full SHALL arrive with its data, without bars.

#### Scenario: A quick collection
- **WHEN** a person on `/sheets` selects "Christmas" in the rail, and its sheets arrive after 50ms
- **THEN** the collection's page fades in with its rows, without any bars

#### Scenario: A slow collection
- **WHEN** a person on `/sheets` selects "Christmas" in the rail, and its sheets take two seconds to arrive
- **THEN** the collection's page fades in after a moment with bars in place of the rows, and the rows show when they arrive

#### Scenario: Back to a slow list
- **WHEN** a person opens a sheet from `/sheets`, edits it, picks Done, selects Back, and the list takes two seconds to arrive
- **THEN** the sheet drops off the list's page with bars in place of the rows, and the rows show when they arrive

#### Scenario: A first load
- **WHEN** a person opens `/collections/:id` in a new tab
- **THEN** the page arrives with its rows, without bars

### Requirement: Data during a move
Data that arrives while a page still moves in SHALL show once the move has ended, in place of the skeleton's bars.

#### Scenario: Data during the move
- **WHEN** a person selects a row on `/sheets`, and the sheet arrives while it still rises
- **THEN** the sheet rises with bars in place of its lines, and the lines show when the rise has ended

### Requirement: What the skeleton already knows
A skeleton SHALL show for real what the browser already knows. A collection SHALL show its name and its number of sheets, and as many rows of bars as it has sheets, up to a screenful. A sheet opened from a row SHALL show its title and artist. The account page SHALL show as many passkey rows of bars as the account has passkeys, and "No passkeys yet" when it has none.

#### Scenario: A collection's count
- **WHEN** a person selects "Christmas", which holds 3 sheets, and its sheets are slow to arrive
- **THEN** the page shows "Christmas", "3 sheets" and three rows of bars

#### Scenario: A sheet from a row
- **WHEN** a person selects "Stille Nacht" on `/sheets`, and the sheet is slow to arrive
- **THEN** the sheet rises with "Stille Nacht" and its artist in the heading, and bars in place of its lines

#### Scenario: The account's passkeys
- **WHEN** a person with one passkey selects the account in the navigation on a phone, and the passkeys are slow to arrive
- **THEN** the page shows one passkey row of bars, and the real row takes its place without the rows below it moving

### Requirement: No skeleton when a page loads again
A page that loads its data again without a move to another page, such as after a change on one of its rows or during a search, SHALL keep what it shows until the new data is there.

#### Scenario: After deleting from a row
- **WHEN** a person deletes a sheet from its row on `/sheets`
- **THEN** the other rows stay on screen while the list loads again

#### Scenario: Another collection
- **WHEN** a person on the collection "Christmas" selects "Campfire" in the rail, and its sheets are slow to arrive
- **THEN** the page shows "Campfire" with bars, not the sheets of "Christmas"

### Requirement: Bars never blink
Once a page's bars show, they SHALL stay for at least 400ms, with or without a move. A page whose data arrives within the time it waits SHALL show no bars at all, also without a move, as with reduced motion.

#### Scenario: A quick page without a move
- **WHEN** reduced motion is on and a person selects "Christmas" in the rail, and its sheets arrive after 50ms
- **THEN** the sheets show without any bars before them

#### Scenario: A slow page without a move
- **WHEN** reduced motion is on and the sheets of "Christmas" take a second to arrive
- **THEN** bars show in the rows' room after a moment, and stay until the sheets are there

#### Scenario: Data just after the wait
- **WHEN** a person selects "Christmas" in the rail, and its sheets arrive after 200ms
- **THEN** the page shows with bars, and the bars stay at least 400ms before the sheets replace them

### Requirement: Bars in the dialogs that load
"Add sheets" and "Choose collections" SHALL show bars in their list while it loads, but only when it takes longer than 200ms; until then the list's room SHALL stay empty. Once shown, the bars SHALL stay for at least 400ms, so they never flash. Controls that need the list SHALL wait until it is there. On a sheet's page, in play and in edit mode, "Choose collections" SHALL open with its list, without bars. From a row's menu, its list SHALL start loading when the menu opens.

#### Scenario: Choose collections
- **WHEN** a person picks "Choose collections…" in a row's menu, and the collections are slow to arrive
- **THEN** the dialog shows its title and rows of bars, "New collection" can't be picked yet, and "Done" closes it

#### Scenario: A quick list
- **WHEN** a person picks "Choose collections…" in a row's menu, and the collections arrive after 50ms
- **THEN** the collections show without any bars before them

#### Scenario: On a sheet's page
- **WHEN** a person opens "Choose collections…" in the menu of a sheet's page, in play or in edit mode
- **THEN** the dialog opens with the collections and their ticks, without bars, and keeps its size

### Requirement: Data fades in where the bars were
When a page's data arrives after its bars showed, what takes the bars' place SHALL fade in, in a short fade. What already showed for real, such as the heading, the top bar and the search field, SHALL stay as it is. Taps and typing SHALL work while it fades. The fade SHALL play only for the first data after the bars: rows that show later, such as new search results, SHALL show at once.

#### Scenario: A slow collection
- **WHEN** a person selects "Christmas" in the rail, and its sheets take two seconds to arrive
- **THEN** the rows fade in where the bars were, and "Christmas" and "3 sheets" stay as they are

#### Scenario: Back to Sheets
- **WHEN** a person steps back from a sheet to `/sheets`, and the fresh data takes two seconds to arrive
- **THEN** Recent's cards fade in where Recent's bars were, and the list stays as it is

#### Scenario: A search after the fade
- **WHEN** a person on `/sheets`, whose rows faded in, searches for "nacht"
- **THEN** the results show at once, without a fade

### Requirement: Dialog lists fade in where the bars were
When the list in "Add sheets" or "Choose collections" arrives after its bars were seen, it SHALL fade in, as a page's data does. A list that arrives while its bars are still unseen SHALL show at once.

#### Scenario: A slow list
- **WHEN** a person picks "Choose collections…" in a row's menu, and the collections take a second to arrive
- **THEN** the collections fade in where the bars were

#### Scenario: A quick list
- **WHEN** a person picks "Choose collections…" in a row's menu, and the collections arrive after 50ms
- **THEN** the collections show at once, without bars or a fade

### Requirement: Pages known from the start
The app SHALL know every page an address can lead to from the first page load. A page change inside the app SHALL NOT wait to ask the server which page an address leads to.

#### Scenario: A sheet opened for the first time
- **WHEN** a person on `/sheets` opens a sheet they haven't opened in this session
- **THEN** the app asks the server only for the sheet's data, not which page its address leads to

### Requirement: The wait counts from the tap
The wait for a page's data SHALL end at most 150ms after the tap, also on a step back in the history. Time spent before the data is asked for, such as loading the page's code, SHALL count toward those 150ms.

#### Scenario: A sheet whose code is slow
- **WHEN** a person opens a sheet for the first time in a session, its code takes 100ms to load, and its data is slow
- **THEN** the sheet rises with bars, without the loading bar

### Requirement: Back shows the page as it was left
On a step back or forward in the history to Collections, a collection, the account page or a search on Sheets, the page SHALL show at once what it showed when it was left, at the same scroll, without waiting for the server. It SHALL then load again and keep what it shows until the fresh data is there. This applies only when the page was shown in this session and no change was made since. A sheet SHALL load as before.

#### Scenario: Back to a slow collection
- **WHEN** a person opens a sheet from the collection "Christmas", selects Back, and the collection takes two seconds to arrive
- **THEN** the sheet drops off "Christmas" with its rows and no bars, and the heading moves back into its row

#### Scenario: Fresh data after Back
- **WHEN** a sheet was added to "Christmas" on another device, and a person goes back to "Christmas"
- **THEN** the page shows its rows as it left them, and the new sheet's row shows when the fresh data arrives

### Requirement: Back to Sheets
On a step back or forward to Sheets without a search, the page SHALL wait up to 150ms for its fresh data, as on any other move. When the data is late, or the browser showed its own move, Sheets SHALL show the list as it was left at once, with bars only in "Recent", since opening a sheet changes "Recent". The rest SHALL follow "Back shows the page as it was left".

#### Scenario: Back to Sheets when slow
- **WHEN** a person opens a sheet from `/sheets`, selects Back, and the list takes two seconds to arrive
- **THEN** the sheet drops off the list with its rows, "Recent" shows bars, and the cards show when the data arrives

#### Scenario: Back to a quick list
- **WHEN** a person opens "Stille Nacht" from `/sheets`, selects Back, and the list arrives after 50ms
- **THEN** the sheet drops onto the fresh list without bars, with "Stille Nacht" first in "Recent"

### Requirement: The frame on a step back
On a step back or forward to a screen of the shell, the navigation SHALL show the collections as it last showed them, without waiting for the server. They SHALL load again with the page.

#### Scenario: Slow collections
- **WHEN** a person goes back from a sheet to the collection "Christmas", and the list of collections takes two seconds to arrive
- **THEN** the sheet drops off "Christmas" at once, with the rail and its collections

### Requirement: A change forgets what Back shows
Any change to the person's data SHALL forget every page kept for a step back. A step back after a change SHALL load the page as on any other move.

#### Scenario: A renamed sheet
- **WHEN** a person opens "Amazing Grace" from `/sheets`, renames it to "Grace" in edit mode, picks Done, and selects Back
- **THEN** Sheets never shows "Amazing Grace"

### Requirement: A failed load after Back
When the page fails to load again after a step back, offline too, it SHALL keep what it shows, without a note.

#### Scenario: Offline Back
- **WHEN** a person opens a sheet from the collection "Christmas", goes offline, and selects Back
- **THEN** "Christmas" shows its rows as it left them, and stays
