# Spec Delta

## MODIFIED Requirements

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

### Requirement: New sheet floating on phones
In a window up to 640px wide, "New sheet" SHALL be one square button with a plus, floating above the bottom bar at the right, on every screen in the shell. It SHALL open the same four ways as in the rail. The empty library SHALL show its cards and no floating button.

#### Scenario: On Collections
- **WHEN** a person with collections opens `/collections` on a phone
- **THEN** the floating button is "New sheet", and it opens "Write a new sheet", "From photos…", "From Ultimate Guitar…" and "From a recording…"

#### Scenario: Empty library on a phone
- **WHEN** a person who has no sheets opens `/sheets` on a phone
- **THEN** the page shows the four cards and no floating button

### Requirement: The "New sheet" menu on phones
On a phone, "New sheet" SHALL open its four ways as large buttons stacked above it, over the dimmed screen, and turn into a "Close" button while they are open. The ways SHALL rise above the button one after another, the nearest first, while the screen dims. Escape, "Close" and a tap on the dimmed screen SHALL close them, faster than they came in, with focus back on "New sheet".

#### Scenario: Opening the menu on a phone
- **WHEN** a person on a phone selects "New sheet"
- **THEN** "Write a new sheet", "From photos…", "From Ultimate Guitar…" and "From a recording…" show above the button over the dimmed screen, and the button reads "Close"

#### Scenario: The ways rise in turn
- **WHEN** a person on a phone selects "New sheet"
- **THEN** "From a recording…", nearest the button, starts to rise first, then "From Ultimate Guitar…", then "From photos…", then "Write a new sheet"
