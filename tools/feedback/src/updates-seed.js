// Updates del juego publicados en #beta-updates de Discord (pegados por Trapo el 2026-12-03).
// Se cargan solos una vez (clave updates_seed en cursors). Los nuevos se pegan desde el panel.
// Solo desde la v0.6.8: lo anterior es de antes de que el panel tuviera feedback.
export const SEED_UPDATES = [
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
    version: 'v0.6.25', released_at: '2026-12-03T12:00:00Z', body: `Playtest Update v0.6.25: Handoff, Chat, Friends and Social Ratings
- Handoff: hold Q with the ball to hold it out; a teammate takes it from your hand, or let go to toss it softly
- Players accelerate instead of hitting full speed at once; sharp cuts cost speed
- The ball is protected for 0.8 s after a player gets it (was 0.5 s); a shield shows on protected balls
- The rim reacts and flexes when a ball hits it
- Passes bounce off the rim harder than shots
- A Golden Basket empties everyone's power jump charge
- Stamina recovers faster on bigger courts
- Text chat (Enter), team chat and direct messages
- Player menu: send message, invite, join, add friend, mute voice, mute chat, report, kick
- Setting for who can message and invite you
- Invite prompts (never mid-match)
- Voice and chat mutes are separate
- FRIENDS tab in the pause menu to see and join friends
- Like or Dislike other players after matchmade matches; social rating
- Report players for cheating, harassment, hate speech or losing on purpose
- Leave match in the pause menu, with matchmaking cooldown for repeat leavers
- Forfeit vote after 2 minutes
- A matchmade team whose players all left forfeits
- Players who leave are marked LEFT and can't be MVP
- Setting a screen at jogging speed hop-stops into it
- Faster screen pose; stumble hit effect on the player's body
- Host Settings tab: only the host can change settings
- Practice court size option
- Single Invert vertical look toggle for mouse, controller and spectator
- Simplified scenery on by default for better frame rate
- New players get a TALK TO THE COACH sign
- Signs leading to the clothing shop for players who never visited it
- New players unlock matchmaking after 10 lobby matches
- Progress saved per Steam account, ready for Steam Cloud
- Fixed host migration failing with a game license error
- Fixed long matchmaking searches stalling
- Fixed a stutter on the first basket of a session
- Fixed a stutter on the first shot or pass after a crossover`,
  },
];
