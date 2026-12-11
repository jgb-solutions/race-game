/**
 * The open choices for live rooms, each a one-line switch, so a decision changes a value here
 * rather than the room's code. Rooms run on the values marked "for now".
 */
export const ROOM_RULES = {
  /**
   * Q1, what other racers see as your name. 'car': "Racer 3", by car number.
   * 'generated': a fun name with a reroll button; 'free': a nickname with a word filter;
   * 'generated-free-with-friends' (for now): generated in public rooms, free text in
   * friend rooms, before any accounts exist. Checked by names.ts on the server.
   */
  names: 'generated-free-with-friends' as 'car' | 'generated' | 'free' | 'generated-free-with-friends',
  /**
   * Q2, a public race when few people are online. 'bots-after-wait': start after `publicWaitMs` and
   * fill empty lanes with labelled bots; 'two-humans': wait for a second person; 'off' (for now):
   * no public queue, friend rooms and practice only.
   */
  publicFill: 'off' as 'bots-after-wait' | 'two-humans' | 'off',
  publicWaitMs: 8000,
  /**
   * Q3, how a friend race starts. 'host' (for now): the host presses Start;
   * 'all-ready': it starts by itself once everyone has pressed Ready.
   */
  friendStart: 'host' as 'host' | 'all-ready',
}
