// Updates del juego publicados en #beta-updates de Discord (pegados por Trapo el 2026-12-03).
// Se cargan solos una vez (clave updates_seed en cursors). Los nuevos se pegan desde el panel.
// Todas desde la v0.5.12 (la v0.5.12 no tenía hora, va al mediodía).
export const SEED_UPDATES = [
  {
    version: 'v0.5.12', released_at: '2026-07-12T12:00:00Z', body: `First Beta Update
- Early Jungle environment
- Smoother environment switching
- Saved character customization
- Fixes for the dab animation and head movement`,
  },
  {
    version: 'v0.5.13', released_at: '2026-07-12T20:00:00Z', body: `v0.5.13 Beta Update
- Environment-specific team palettes, including a colour-blind-friendly red/blue option
- Coloured sweatbands so teams are easier to identify
- Game Settings and Match Settings menus
- Full controls screen (F1)
- Cancel a charged jump with Ctrl
- Buzzer-beater support: shots released before time expires still count
- Reworked teammate boosts: jump as you reach another player's hands
- Fixed the Jungle ball respawning near the fences`,
  },
  {
    version: 'v0.5.14', released_at: '2026-07-13T10:58:00Z', body: `Update v0.5.14 - Small improvements
- Clearer scoreboard and countdown timer UI
- Improved hoop score detection and net physics
- Shots only count when the ball goes down through the hoop
- More saturated Jungle team shirts
- Fixed the Jungle referee T-pose`,
  },
  {
    version: 'v0.5.16', released_at: '2026-07-20T12:42:00Z', body: `Update v0.5.16 - New Crossover Dribble
- New crossover move while dribbling (Middle Mouse Button)
- Regular dribble sits more naturally at the player's side
- Layups take vertical aim into account
- Refined ball and hoop net interaction`,
  },
  {
    version: 'v0.5.17', released_at: '2026-07-21T09:47:00Z', body: `Update v0.5.17 - Gameplay Polish
- Referee animation at match start
- Players fade out when too close to your camera
- Audio for the crossover
- Fixed right hand stuck in a pose after passing while moving`,
  },
  {
    version: 'v0.5.18', released_at: '2026-07-21T19:20:00Z', body: `Update v0.5.18 - Further Polish
- Dynamic hairstyles with secondary motion
- Camera keeps wider field of view while airborne and running
- Boosts activate automatically in a teammate's boost area; opponents can't boost each other
- Fixed the Jungle scoreboard showing no text`,
  },
  {
    version: 'v0.5.24', released_at: '2026-07-24T09:14:00Z', body: `Update v0.5.24 - Dynamic Ball Reactions
- Players in defensive stance react when hit by a fast ball
- Referee reacts when hit by a ball
- More reliable ball impact sounds
- Match setting to mute the opposing team's voice chat
- Fixed dynamic hair not working in builds
- Fixed not being able to jump straight up to finish a play after a gather
- Host disconnect returns players to the main menu with a clear message`,
  },
  {
    version: 'v0.5.34', released_at: '2026-07-28T16:57:00Z', body: `Update v0.5.34 - New Moon Environment
- New Moon court with lower gravity
- Head follows free-look more naturally
- Legs extend during airborne shots`,
  },
  {
    version: 'v0.5.38', released_at: '2026-08-05T11:32:00Z', body: `Update v0.5.38 - New name DUNK, Moon Court Improvements and General Polish
- Moon hoop graphics, force field around the Moon court, impact effects and sounds
- Leaving the Moon court makes you suffocate and lose stamina
- Sand footstep and landing sounds on the Moon
- Jumping into a ceiling slows you smoothly
- Dunks require a valid height range and the correct side of the backboard
- Fixed ball misbehaving when the host dunked
- Left and right handed dunks and boost jumps
- Cleaner layup release
- Menus no longer leave basketball controls active in the background
- Fixed jump animation not playing right after grabbing the ball`,
  },
  {
    version: 'v0.5.42', released_at: '2026-08-10T15:59:00Z', body: `Update v0.5.42 - Emote Wheel, Spectator Mode and Gameplay Improvements
- Emote wheel (G) and new emotes
- Spectator mode with free camera
- Steal attempts can slap nearby empty-handed players, with an off-screen hit indicator
- Fewer cases of players in the wrong position, falling through the map or camera jumps after loading
- Fixed head snapping during dunks for non-host players
- Fewer ball jumps, delayed handoffs and position corrections after throws for non-host players
- Fixed head rotating erratically when looking up or down
- Name tags stay centred above heads
- Better blocking around the Moon force field
- Matches no longer require every player to be inside the court to start`,
  },
  {
    version: 'v0.5.43', released_at: '2026-08-11T08:56:00Z', body: `Update v0.5.43 - Practice Progression and Audio Controls
- Practice baskets count towards your personal total, with streaks
- Separate volume sliders for voice chat, sound effects and music
- Fixed other players' shots, passes and layups freezing mid-air
- Fixed head freezing during crossovers
- More reliable when several players join at once`,
  },
  {
    version: 'v0.5.45', released_at: '2026-08-21T14:01:00Z', body: `Update v0.5.45 - Procedural Catching, Eye Tracking and Knockouts
- Reworked catching: keep the incoming ball in view to catch automatically; E only picks up stationary balls
- Eyes follow nearby players and the ball
- Fast balls can knock players down; knocked-out players are dazed
- Ball hits cause recoil and drain stamina
- Settings toggles to hide the HUD and name tags
- Controller support for spectator mode
- Fixed a valid basket sometimes failing to register
- Smaller referee
- Minimum-charge jumps slightly stronger; full charge slightly faster`,
  },
  {
    version: 'v0.5.47', released_at: '2026-08-25T15:20:00Z', body: `Update v0.5.47 - Knockout Voice Effect, Free Look Throws and Catching Polish
- Knocked out players' voice is muffled instead of muted
- Temporarily ungrabbable balls show a red highlight
- Throw aiming works while using free look
- Setting to prevent knockouts during practice
- Very light hits no longer drain stamina
- Steadier procedural catching
- Fixed not being able to grab the ball right after a match started
- Knockouts need a stronger, more direct impact
- Automatic recovery when stuck against corners, slopes or the School statue
- Fixed new players seeing someone holding the ball when they weren't
- Fewer hitches when several people join`,
  },
  {
    version: 'v0.5.50', released_at: '2026-09-05T16:00:00Z', body: `Update v0.5.50 - More Customisation, Bigger Courts and Smoother Multiplayer
- Six new character presets, new hairstyles, clothing, mouths and eyes
- Large court layout in the School environment for bigger teams
- Court size options in match settings
- Better hoop net movement on swishes
- New match music track
- Gameplay tips on the loading screen
- Game starts straight in your own session without a main menu
- Join someone's session several times without restarting`,
  },
  {
    version: 'v0.5.53', released_at: '2026-09-14T10:46:00Z', body: `Update v0.5.53 - Pass Calls and Custom Controls
- Call for Pass action (Middle Click)
- Reworked shooting animations with a more natural release
- Layups can be steered with sideways and backward input
- Dunks start automatically at a valid position
- Buzzer-beater support for airborne plays and dunks
- Crossover right after getting the ball starts a dribble with the other hand
- Controls can be changed from the F1 screen
- Option to hide input hints
- Clearer scoring feedback
- High-five the referee
- Defensive stance no longer makes nearby players snap upward`,
  },
  {
    version: 'v0.5.55', released_at: '2026-09-18T13:26:00Z', body: `Update v0.5.55 - New Lobby Environment, Pause Menu and Public Lobbies
- New lobby environment
- New pause menu with lobby player list
- Browse public lobbies (worldwide, nearby, friends), sorted by ping, players or name
- Public or Friends Only lobbies with optional password
- Connection quality indicator and FPS counter
- On-court hints for new players
- Smoother shooting animation
- Practice baskets give 20 or 30 points
- Running into a defender stops your momentum
- Jump colliders match the character's body
- Smoother match start`,
  },
  {
    version: 'v0.5.63', released_at: '2026-09-25T16:47:00Z', body: `Update v0.5.63 - Jungle Vine Swinging and Layup Lessons
- Refreshed Jungle scenery
- Vine swinging in the Jungle
- Talk to the Lobby referee and shopkeeper
- Layup Lesson from the Lobby referee
- Join requests for Friends Only lobbies
- Hosts can kick players
- Refined layup releases
- Landing keeps horizontal momentum more smoothly
- Fixed clothing clipping at the waist`,
  },
  {
    version: 'v0.5.68', released_at: '2026-10-03T23:52:00Z', body: `Update v0.5.68 - Find a Match, Track Your Stats and Show Off
- Matchmaking from the pause menu, solo or with a party of up to three
- Matchmade games last seven minutes; opponents' voice muted
- Ready Check for lobbies of two or three
- Ball Spin emote
- Dunks can fail and hit the rim if you're not close enough
- Full-charge shots take slightly longer; layups need a quicker tap
- Teams line up in formation at match start
- New stamina bar look
- Large court in Jungle and Moon
- Clearer early-game guidance and shooting instructions
- End-of-match stats, team totals and MVP
- Match history and profiles
- Anonymous feedback from the pause menu and a post-match questionnaire`,
  },
  {
    version: 'v0.5.75', released_at: '2026-10-06T22:15:00Z', body: `Update v0.5.75 - Defensive Pressure, Pump Fakes and Matchmaking Improvements
- Defenders put more pressure on dribblers; ball handlers shield the ball and slow down
- New Pump Fake (Middle Mouse while aiming)
- Starting a steal takes you out of defensive stance
- Balls less likely to get stuck on hoop supports, and get freed if they do
- Dunk camera shake, with a Reduce Motion setting
- Match searches widen sooner (2v2 after 3 min, 1v1 after 5 min)
- Matchmaking with distant friends works more reliably
- Lobby stays open while searching
- Match results show portraits; view stats, Steam profile or add friend
- Recently Played With on Steam
- Smoke puffs on sprint, jump and land
- Improved lobby scenery`,
  },
  {
    version: 'v0.5.83', released_at: '2026-10-16T17:35:00Z', body: `Update v0.5.83 - The Shop Is Open, Tickets, New Languages and Gameplay Improvements
- Lobby shop with hairstyles and clothing, unlocked with tickets
- Tickets from practice baskets (streak bonus) and completed matches
- More practice balls for bigger groups
- Improved dunk animations
- Reworked pause menu with a matchmaking panel
- Guests can leave a lobby to return to their own
- Keep playing while waiting for a join request
- Hosts can assign teams
- Voice chat opt-in on first launch; crossed-out speaker icon
- Pause-menu controls for voice chat and microphone
- Spanish translation; change language without restarting
- Improved overall game performance`,
  },
  {
    version: 'v0.6.8', released_at: '2026-11-05T12:05:00Z', body: `Playtest Update v0.6.8: Rematches, Voice Chat, Discord Presence and more
- Rematch voting after matchmade games
- Players without a team move behind the referee during matches; the nearest fence fades so they can watch
- Steals from behind are now rarer (only when the stealer's hand actually collides with the ball)
- Prompt for players getting their first high-five offer
- Sound for dunks that rim out
- Half-court mode: players can move freely into the other half; the ball no longer respawns when crossing the halfway line
- Half-court mode: after a basket the conceding team takes the ball straight away; scorers can't touch it until cleared behind the 3-point line
- The ball no longer teleports to the centre of the court when a match ends
- Your chosen team stays selected after a match ends
- Improved off-screen ball indicator (team colour, size by distance)
- Team indicator at the start of matches to identify your team's colour
- Browse Lobbies shows players online and a "Show full lobbies" option
- Rebind controls button in Settings > General
- Optional push-to-talk voice chat (V by default, rebindable)
- Key to mute your microphone (M by default)
- Live microphone level bar in Settings > Audio
- HUD voice icon shows muted / push-to-talk state
- Smoother transitions into and out of defensive stance
- Improved how other players' heads fade near your camera
- Catching the ball mid-air on the way to a dunk goes straight into the dunk pose
- Lobby: balls and players can come in over the fences from outside to allow trick shots
- Lobby: soft shadows on the backboard glass, adjusted reflections
- Jungle: bigger scoreboard behind the fence; referee closer to the fence
- Discord integration: rich presence and join lobby through Discord
- Optimised the main lobby for better performance on lower-end PCs
- Improved performance with Low shadow quality
- Fixed layup throws appearing to teleport for other players
- Fixed a held jump charge restarting when shooting after dribbling
- Vine ropes no longer teleport when a player lets go`,
  },
  {
    version: 'v0.6.14', released_at: '2026-11-12T11:59:00Z', body: `Playtest Update v0.6.14: Power Jump, Dunk Blocks, More Tutorials, Ready Checks and more
- Power Jump: scoring, passing, blocking and stealing fill a meter; press F for a Power Jump
- Shot clock (5-60 s) option for lobby matches
- Points to win: matches can end at a target score; matchmade games play to 21; default match timer is 5 minutes
- Goaltending rule with GOALTENDING banner
- The 3-point line is farther out and the area is bigger
- Jump shots and dunks are scored from where you take off
- Extra Large court for teams of four or more; half-court uses the larger court
- Referee teleports behind the fence after tip-off
- Defenders in defensive stance can now block dunks
- Jumping while dribbling now gathers the ball when you land
- Layups can be steered in any direction, including analog stick
- Players are protected from steals for half a second after catching the ball
- Steal attempts have a short cooldown and cost slightly more stamina
- Quick passes are slightly faster
- Passes that hit the rim or backboard can be grabbed again immediately
- Strong throws are slightly less accurate; shots bounce harder off the backboard
- Quieter slam sound when a dunk rims out
- Learn to Play menu with lessons: Layups, Protect the ball, Steal the ball on a Training court
- Ready check before lobby matches
- Players can end a match for everyone from the team panel
- Lobby hosts can set the player limit from 2 to 8
- Browse Lobbies shows match time left; ping colours
- Rematches keep each team's colour and basket
- Sound when matchmaking finds a match; sound and taskbar flash for join requests
- Redesigned scoreboard (Your Team / Opponent), shot clock under match clock
- Hold Tab to see every player's points, assists, steals and blocks
- Shot charge time slider in Settings > General
- Simplified scenery option for lower-end PCs
- Camera view slightly wider; player heads a little smaller
- Fixed baskets failing to count when the ball grazed the back of the rim
- Fixed dunks interrupted by a steal or knockout still slamming
- Fixed valid dunks rejected or slammed twice
- Fixed a match freeze when a tip-off jumper left
- Fixed the ball appearing to stay in another player's hand after being knocked loose
- Fixed loading stuck on a black screen
- Fixed Discord invites failing
- Fixed wrong player counts in the lobby browser
- Fixed sprinting stopping after switching keyboard layouts
- Fixed racing wheels / joysticks making characters walk on their own
- Fixed the ball wrongly called out of bounds on the Jungle court
- Fixed nametags stuck at the wrong size`,
  },
  {
    version: 'v0.6.19', released_at: '2026-11-26T12:49:00Z', body: `Playtest Update v0.6.19: Screens, Dribbling Stance, One-Handed Passes, Rebounds, Shooting Stats, Ball Launcher, Controller Support, New Languages and a New Look
- Screens: hold Q to set a screen that stops and slows opponents
- Dribbling stance: hold Left Ctrl while dribbling to plant your feet (side and back stances)
- Crossover follows your stance: between the legs and behind the back moves
- Dribble Energy bars for advanced dribble moves
- Crossover bounce pass (hold right click while crossing over)
- Quick one-handed pass while dribbling on the move
- Right click pump fakes jump shots; left/middle click fakes passes
- Power Jump direction locks in at the crouch; knocks players aside; rebindable
- Steals on a held ball reworked to be more reliable: if the holder's body is between you and the ball, the ball is safe
- Running towards or away from the hoop adds less power to jump shots
- Moving and long jump shots bounce off the rim harder
- Standing jumps go a little higher
- Ball launcher in the Lobby store (50,000 tickets)
- Redesigned menus and HUD with a cleaner look
- Animated basket banners
- Name tags float above players without a card (option in Settings > Interface)
- Partial German, French and Simplified Chinese translations; Spanish reviewed
- Shots scored from where you release the ball again; every dunk is worth two
- Goaltending judged by where the ball is touched
- 24-second shot clock on by default in lobby matches, always on in matchmade
- 5-second count when holding the ball at the edge of the court with an opponent close
- After a basket the scoring team waits behind the halfway line
- Free Throws tie-break ends straight away on a miss
- Half court plays make-it-take-it by default; coin flip for first possession
- Win by two option in Match Settings
- New Shooting lesson in Learn to Play
- Stealing lesson is now a Defense lesson (stance, stopping drives, blocking)
- Layup lesson explains direction and switching hands
- Knockout tip reminds you to face the ball in defensive stance
- Rebounds are now tracked
- Field goals and 3-pointers tracked; FG % and 3PT % in profiles
- Catching an opponent's shot counts as a block; catching a pass counts as a steal
- Throws caught by a teammate count as passes and assists
- Profiles show per-match averages
- Match history is shared; privacy setting for who can see it
- Hold Tab any time to see everyone by team with ping
- Hosts can name their lobby; search lobbies by name
- New lobbies open with a 6-player limit by default
- Hosts can shuffle or balance teams by skill
- Matchmaking builds even teams by skill; leaving early counts as a loss
- Find Match shows 2v2, 3v3 and 4v4 (some coming soon)
- 40 seconds to accept a found match
- Warning when your upload can't keep up while hosting; matchmaking prefers better hosts
- Mute other players' voice chat from their profile
- Official controller support (Xbox, PlayStation, Switch, Steam Deck icons) with layouts, rebinding, deadzone and aim options
- The game tells you when a new version is out on Steam
- Report bugs from the pause menu or with F8 (screenshot + logs)
- Fixed getting stuck in the shooting pose
- Fixed shots not counting when the ball sat on the rim before dropping in
- Fixed defenders in stance knocked out by balls hitting their legs
- Fixed players stuck in the falling pose on an edge
- Fixed the Arena hoop shifting out of place after the first dunk
- Fixed Show full lobbies not listing full lobbies
- Fixed pause menu list including players still loading
- Pause, customisation and shop cameras no longer zoom on your head near a fence
- Balls stuck behind the backboard are pushed free sooner`,
  },
  {
    version: 'v0.6.22', released_at: '2026-11-27T15:31:00Z', body: `Playtest Update v0.6.22: Small Improvements and Fixes
- Screens take effect sooner and are a little wider
- Running into a screen keeps you slowed while touching it
- Jogging or sprinting into a screen from any side makes you stumble
- Defensive stance no longer pushes a player setting a screen
- Dribbling stance has its own rebindable control (Left Ctrl)
- Rebinding a control to a key already in use swaps the two
- Controls screen (F1) lays itself out automatically
- Controller: light trigger pull charges shots and passes more slowly
- Controller: a light stick tilt no longer cancels a standing jump charge
- Shuffle and balance buttons also place players without a team
- Ball launcher balls only knock players out on hard hits
- Fixed the ball stuck in a player's hands after a shot clock violation
- Fixed steal attempts doing nothing while offering a high five
- Fixed a stutter the first time the ball spun in a session`,
  },
  {
    // Pegado por Trapo el 2026-12-04 (antes figuraba como v0.6.25 con una versión resumida). Discord: 3 dic 14:06.
    version: 'v0.6.27', released_at: '2026-12-03T14:06:00Z', body: `Playtest Update v0.6.27: Handoff, Chat, Friends and Social Ratings
- Handoff: hold Q (A on a controller) with the ball to hold it out on your palm; a teammate who comes within reach and looks at it takes it. Let go to toss it softly where you're aiming. Q no longer drops the ball in practice.
- Players now accelerate instead of hitting full speed at once: walking pace first, jogging in about 0.3 s, full sprint in about 1 s. Sharp cuts cost speed; players without the ball reach a slightly higher top speed.
- The ball is now protected for 1.25 s after a player gets it (was 0.5 s). Clicking at a protected ball does nothing and costs nothing.
- A thin ring around the crosshair shows when you can steal again.
- The steal cooldown is a little longer (0.85 s, was 0.625 s), but a slap that lands on a player without the ball cuts it back down and flashes a hit marker.
- When your defensive stance slows a dribbler you can see it: a fading trail and a soft circle on the floor.
- A fire next to the name tag shows when a player's power jump is ready.
- Catching a pass follows where you're looking, so passes from the side are no longer missed with free look.
- The rim now reacts and flexes when a ball hits it.
- A Golden Basket now empties everyone's power jump charge, so overtime starts even.
- Stamina recovers faster on bigger courts; an empty bar refills in the same time on every court size.
- A ball falling part-way through the rim is protected by goaltending; shots hitting a defender's body or stance are judged by the goaltending rule too.
- If a steal or block leaves the ball loose as the shot clock hits zero, play goes on (defence pickup is a change of possession).
- In half-court matches, a loose ball bounces off the centre line instead of rolling into the other half.
- New post-match options after matchmade matches: LOBBY WITH ALL, REMATCH or KEEP TEAM, with visible votes.
- AUTO-QUEUE checkbox next to the countdown, shared across your party.
- Text chat: Enter to open, Tab for team chat in matches, direct messages, messages pop up above name tags, Steam text filter and spam limits.
- Player menu (right-click a player): send message, invite, join, add friend, mute voice, mute chat, report, kick for hosts. New "Messages and invites from" setting.
- Voice and chat mutes are separate.
- New FRIENDS tab in the pause menu to see what friends are doing, join them or invite them.
- Like or Dislike other players after matchmade matches; social rating with a heart and a number.
- Report players for cheating, harassment, hate speech or losing on purpose.
- Leave match in the pause menu during matchmade matches, with a matchmaking cooldown for repeat leavers (1, 5, then 15 minutes).
- Forfeit vote after 2 minutes on the match clock.
- A matchmade team whose players have all left now forfeits instead of the match being cancelled.
- Players who leave are marked LEFT and can't be MVP.
- New MOVES tab in the F1 controls listing every move with your own bindings.
- Cancel jump charge is its own control (Left Ctrl, or LB on a controller) and can be rebound.
- On a controller, the dribbling stance and the screen can be rebound; the stance can be held or toggled.
- F1 controls switch between keyboard and controller drawings; emote keys named after their emotes; left and right click can be rebound.
- Every menu now works with a controller.
- Look stick default deadzone is 10% (was 6%) to stop drifting; the slider shows live tilt.
- New "Between legs: ball side" setting.
- On a controller, running on L1 while aiming or offering a handoff no longer starts a crossover.
- Setting a screen at jogging speed or faster hop-stops into it instead of stopping dead.
- The screen pose plays faster.
- Host Settings tab: "Only the host can change settings".
- New Practice court size option (Normal, Large, Extra large).
- One Invert vertical look toggle for mouse, controller and spectator camera.
- New language: Brazilian Portuguese.
- New players unlock matchmaking after 10 lobby matches.
- New players get a TALK TO THE COACH sign; signs lead players who never visited the clothing shop to it.
- Shooting drill shows only the button you need next.
- Progress is saved per Steam account and ready for Steam Cloud.
- The public match history was reset during a server upgrade.
- Holding a direction as you catch the ball no longer starts a dribble straight away.
- Going into the defensive stance stops any emote or high-five offer.
- Fixed host migration failing with a game license error when the host quit.
- Fixed long matchmaking searches sometimes stalling.
- Fixed a stutter on the first basket of a session.
- Fixed a stutter on the first shot or pass after a crossover.
- Fixed a stutter the first time a power jump was used in a match.
- Fixed sprint dropping when releasing Alt while holding Shift switched the Windows keyboard layout.
- Simplified scenery is on by default for a better frame rate.`,
  },
  {
    // Pegado por Trapo el 2026-12-04; Discord: 3 dic 18:20.
    version: 'v0.6.29', released_at: '2026-12-03T18:20:00Z', body: `Playtest Hotfix v0.6.29: Player Movement and Defensive stance
- Starting to move and changing direction are instant again: your first step is at jogging speed, and only the stretch from jogging to a full sprint (and the extra top speed without the ball) builds up. A sharp turn now only costs the speed you'd built up past a jog.
- The defensive stance now slows a dribbler by at most 40% (was 60%). Also the stance's pressure zone is now narrower.
- The rim's wobble is softer, and hard hits bend it less.
- A ball released while you're standing against a court fence now bounces back onto the court instead of going through it.
- Faking a shot or pass in mid-air now keeps your jump's momentum instead of dropping you straight down.
- Fixed the ball flashing back into the hand for a frame when tossing a handoff.
- Fixed a bug that allowed you to move indefinitely while offering a handoff.`,
  },
];
