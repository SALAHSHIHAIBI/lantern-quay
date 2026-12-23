# The rules

The classic property game, with UK amounts. This file covers what the code has to be exact about. Section numbers match the tests in `test/rules.test.ts`. Numbers are in `src/engine/board.ts`. Names and card wording belong to each design.

1. **Repeatable.** The number of players, a seed and the list of actions give exactly the same game. Dice and card order come only from the generator stored in the game state.
2. **Start.** Two to eight players start on Go with £1,500. The bank holds 28 deeds, 32 houses and 12 hotels. The first player is drawn at random, which gives everyone the same chance as rolling for it.
3. **Go.** Landing on it or passing it pays £200, including when a card sends you. Going back never pays.
4. **Doubles.** Finish the landing, then roll again. The third double in a turn sends you to jail without moving.
5. **Jail.** Before rolling you may pay £50 or use a card, then play as normal. Or try for a double: it frees you and moves you, with no extra roll. After the third miss you pay £50 and move by that roll. You still collect rent, build and trade in jail. Landing on the jail space by a normal roll is just visiting.
6. **Buying.** A deed the bank owns can be bought at its price by whoever lands on it.
7. **Auctions.** If it is not bought, it is auctioned. Anyone may bid, including the player who declined. Bidding starts at £10 and rises by £1 or more. It goes round in turn, and a new bid lets players who passed back in. Leaving is for good: a player who leaves is not asked again in that auction, and may leave before it is their go, unless they have the highest bid. With no bids, the bank keeps the deed.
8. **Rent.** Charged automatically, so nobody can miss it. An empty street earns double when its owner has the whole colour group, even if another deed in the group is mortgaged. Stations earn £25, £50, £100 or £200, and utilities 4 or 10 times the dice.
9. **Taxes and parking.** Income Tax is £200 and Super Tax is £100, paid to the bank. Free Parking does nothing.
10. **Cards.** Two decks of 16. A used card goes to the bottom of its deck. A get-out-of-jail card can be kept or traded, and goes to the bottom once used. "Next station" pays double rent, and "next utility" ten times a new throw.
11. **Building.** You need the whole group with nothing mortgaged. Build evenly: four houses each, then a hotel. You can build on your turn before or after rolling, or between turns (16).
12. **Selling buildings.** Half price, evenly. Breaking a hotel needs four houses in the bank. With fewer, you can bring the whole group down at once to as many houses as the bank can supply.
13. **Shortages.** If players want more houses or hotels than the bank has, the building is auctioned between those who want it. The others are asked first.
14. **Mortgages.** Pay out half the price. The deed earns no rent. Lifting costs the same plus 10%, rounded up to a whole pound. No building may stand in the group.
15. **Trades.** Money, deeds and jail cards. Both sides must give something, and no building may stand in a traded group. The new owner of a mortgaged deed pays 10% at once, or lifts the mortgage. If they only pay the 10%, lifting later costs another 10%.
16. **Between turns.** Any player can ask for time to build or trade. They get it before the next roll, once for each turn.
17. **Debts.** If you cannot pay, the game waits while you sell, mortgage or trade. A trade must raise enough to pay. You can only give up when the bank could not give you enough.
18. **Bankruptcy.** Buildings are sold at half price. If you owed a player, they get your money, deeds and cards, and settle the 10% on mortgaged deeds. If you owed the bank, your mortgages are cancelled and each deed is auctioned.
19. **Winning.** The last player who is not bankrupt wins. There is no time limit.

One rule is added to the classic ones:

20. **Surrender.** A player may leave the game for good at any time, except in the middle of an auction, a trade or someone else's payment. The host may do it for a player who is not coming back. Their buildings, deeds, money and cards go back to the bank. The deeds have no owner and no mortgage, are not auctioned, and are for sale again to whoever lands on them. Bankruptcy always comes first. A player who owes money cannot surrender while they could still raise it (17). If they cannot raise it, they are bankrupt as in 18, and whoever they owe gets everything.
