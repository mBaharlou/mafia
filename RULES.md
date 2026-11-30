# Mafya – game rules (9-player room)

The server is the narrator ("god"). Everything below is enforced by `game.js` / `server.js`.
Lines marked **[assumed]** were not specified and are my default; change them if wrong.

## Roles (9 players, 3 mafia — one mafia per 3 players)

| Team | Role | Night ability |
|---|---|---|
| Mafia | **Baba** (Godfather) | Picks who dies. One-time shield against the Sniper's shot. Shows as "good" to the Gözcü. |
| Mafia | **Matador** | Blocks one city player's night power (they are told; their role is not announced). Cannot pick the same person two nights in a row. A one-shot charge is not spent. |
| Mafia | **Kötü Doktor** | Protects one mafia member (himself too) from the Sniper. No limits. |
| City | **Doktor** | Protects one player from the mafia kill. Himself only once per game. Same person at most 2 nights in a row, then must pick someone else for a night. |
| City | **Keskin Nişancı** (Sniper) | Total shots = mafia count − 1 (2), max 1 per night, optional. Hits mafia → mafia dies (unless shield/Kötü Doktor; the shot is still spent). Hits city → only the Sniper leaves. |
| City | **Büyücü** | Once per game, brings a dead player back. If it's a mafia, everyone is told a mafia came back (and who). |
| City | **Gözcü** | Asks about one player each night: "Mafya" or "İyi". Baba shows "İyi". |
| City | **Konstantin** | Once per game, at night, brings one eliminated player back. They return at day start with their original role. The morning line names them and does not say their team. Replaces Susturucu at this size only. |
| City | **Silahçı** | Once per game, at night, gives a gun to a player he trusts. The holder may fire during their speech. The shot replaces that day's lynch and night starts. |

There is no Susturucu and no Vatandaş in the 9-player game.

### 12 players (4 mafia, 8 city) — the 9 above, with Susturucu back, plus

| Team | Role | Ability |
|---|---|---|
| City | **Susturucu** | Optionally silences one player for the next day (they can still vote). **[assumed]** not himself. Not seated at 9. |
| Mafia | **Terörist** | If voted out during the day, he takes one living player with him (20 s to pick). |
| City | **Pehlivan** | Two lives: the mafia kill fails twice, the third works. |
| City | **Konstantin** | The single Vatandaş seat. No Vatandaş at 12. |

### 16 players (5 mafia, 11 city) — the 12 above plus

| Team | Role | Ability |
|---|---|---|
| Mafia | **Mafya** | No ability, mafia team. |
| City | **Fedai** | Once, at any moment of the day (speeches, defence, voting): he leaves the game and takes one player with him. Night falls immediately. |
| City | **Vatandaş** ×2 | No ability. The 12-player list had three Vatandaş seats in code before Konstantin; one is already Konstantin, these two stay. |

**Sniper shield (all sizes):** the first mafia kill on the Keskin Nişancı fails; the second works.
A Doktor save does not use up the Sniper's shield or a Pehlivan life.

**Mafia guess:** at night the mafia may guess "player X is role Y" (any special city role, not Vatandaş). Right → that player also leaves. Every guess, right or wrong, uses one right: 1 per game with 9 or 12 players, 2 with 16. Nothing protects against it.

**Gun:** Silahçı gives it once per game, at night, to one other player. The holder may fire once during the day, on their own speech turn (not the 30 s challenge, not defence). The shot replaces that day's lynch. The narrator announces the result and the game goes straight to night: no vote, no defence, no revote.
Mafia target → that player is out. Masum (city) target → the narrator says they are masum and nobody is out.
The morning report is a different vote. It still runs on a morning with no shot, because it happens before speeches. A shot does not spend a report, and the next morning can still hold one.
**[assumed]** the gun works the same in a mafia player's hands.

**Konstantin** may skip. With nobody eligible (nobody out, or only people already brought back), the action is not offered. A player brought back by Konstantin or Büyücü cannot be brought back again. If Konstantin is killed the same night he revives, the revive still happens and the charge is spent; he stays out and the target is alive at day start. A sniper shot aimed at him kills the sniper, not him, and the revive still resolves. Matador block cancels the revive and does not spend it.

**Role hiding:** while Konstantin is alive and has not used the power, the server does not send eliminated players anyone's role, their own role or team, mate flags, or private notes. After he dies or uses the power, they again see only their own role until the game ends. Game over still reveals every role to everyone. The morning report below is counts only and is still sent.

**Matador block** stops that player's night power before it resolves. He blocks one city player. They are told "Matador bu gece yeteneğini kapattı." That line does not name their role, and nobody else is told who was blocked or what they are. It covers every night power: Doktor does not save, Keskin Nişancı does not shoot (the bullet is not spent), Gözcü gets no answer, Susturucu does not silence, Silahçı does not give the gun (the gift is not spent), Büyücü and Konstantin do not revive (the charge is not spent). A blocked Silahçı means no gun the next day. Mafia may infer that and spend the existing role-guess; there is no extra tell. Day powers (Fedai, Terörist) and passive armor (Pehlivan lives, the Sniper shield) are not night actions, so a block does not remove them.
**[assumed]** If Baba is dead, the next living mafia member picks the kill.
**[assumed]** Kötü Doktor protection is checked before the shield, so a protected Baba keeps his shield.

## Flow

1. **Lobby** – the game starts automatically 10 s after the room reaches 9 players.
2. **Day 1 (introductions)** – everyone speaks 50 s in seat order. No vote.
3. **Night 1** – only the mafia wake up for 20 s and see each other (voice + chat between them). No actions.
4. **Morning** – the narrator says who left the game (roles are not shown). Then, if someone is out and a report remains, living players vote yes/no on a count of who is out (see **Morning report**). One vote per morning, before speeches.
5. **Day** – everyone alive speaks 50 s (silenced players are skipped), going round the table.
   Day 1 starts at a random seat; each later day starts **mafia count** seats further (e.g. seat 3 with 4 mafia → seat 7 next day). If that player is out, the next living one starts.
   **Challenge:** once per day, a player who has already spoken can ask the current speaker for 30 s. If the speaker accepts, the requester gets 30 s **extra** after the speaker's turn.
6. **Vote** – everyone may vote for as many players as they like. Needed votes = half of living players, rounded up (9 → 5, 8 → 4, 7 → 4).
   Everyone who reaches it gets 50 s defence, then a second vote among them only. Still reaching it: one → out; several → coin flip, the loser leaves. Nobody → nobody leaves.
   If the gun was fired during the speeches, this lynch does not happen; night has already started. A day with no shot still reaches this vote, and its morning report still runs.
7. **Night** – players choose at the same time (45 s). The screen is not turn-based. When the night ends, the server resolves deterministically: the Matador block is applied first, then the other powers consult it, so a block cancels a power before it resolves. The Doktor save still stops the mafia kill. Deaths are written after the powers, so a player killed that same night still acts unless they were blocked. Mafia can talk to each other. Then back to 4.

**Morning report.** Once each morning, before speeches, if at least one player is out and a use remains. Each living player votes yes or no and may change that ballot until the poll closes. Dead players cannot vote. It closes when yes votes are a strict majority of the players alive at that moment (more than half: 9 alive needs 5, so 4 is not enough; after deaths the threshold is counted again), or when every living player has voted, or when the 15 s timer ends — whichever comes first. There is not a second report vote the same morning.
A passed vote spends one use and shows two numbers only: how many masum (city) and how many mafia are out. No names and no roles. A player Konstantin (or Büyücü) brought back is alive, so they are not in the count. A failed vote spends nothing. Uses for the whole game, from the starting table size: 9 players 2, 12 players 3, 16 players 4. The remaining uses are shown in the UI.

**Winning:** city wins when every mafia is gone. Mafia wins when, as night falls, mafia ≥ city.
Dead players stay as spectators and hear the day. While Konstantin can still revive, they are not shown roles. After he dies or has used the power, they see their own role only. Everyone sees every role when the game ends.

