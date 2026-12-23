# Lantern Quay rules

The unusual cases, written down so the code has something to answer to. Section numbers match the tests in `test/rules.test.ts`. Prices and cards are in `src/engine/board.ts`.

1. **Determinism.** Seed + settings + names + the list of actions gives exactly the same game. Dice and cards come only from the generator stored in the game state.
2. **Harbour Gate.** Sailing past or onto it pays 180, including when a Tide Bottle sends you. Drifting backwards never pays. The first captain is drawn at random, and each later seat starts with 40 more coins, because going first is an advantage.
3. **Doubles.** Roll again after finishing the landing. The third double in one turn sends you to the Fog Bank without moving, and your turn is over once you press End turn.
4. **Fog.** Before rolling you may pay the pilot 60 or fire a flare, then roll as normal. Or try for a double: a double frees you and moves you, with no extra roll. After the third miss you must pay 60 and then move by that roll. If you are short, you raise the money first and still move. You collect tolls while in the fog. Landing on Fog Bank normally does nothing.
5. **Lanterns.** Own the whole district, none of it pawned. Levels within a district may differ by one at most, both when adding and when selling. Lights sell for half price.
6. **Limited supply.** 24 lanterns and 7 beacons for everyone. A beacon is the fourth level and returns 3 lanterns to the stock. Turning a beacon back needs 3 lanterns in stock. If there are fewer, you can only sell every light in the district at once, for the same half price.
7. **Pawning.** Pays half the price. Pawned deeds earn no toll but still count towards owning the district. No light may stand anywhere in the district. Redeeming costs the pawn value plus 10%, rounded up. A pawned deed can be traded and stays pawned, with no fee.
8. **Auctions.** If you refuse a deed it goes to auction, starting with the next captain. Bids rise by 10 or more, go round in turn, and cannot exceed the coins you hold. Once you drop out you stay out. The captain who refused may bid. No bids means it stays for sale.
9. **Trades.** On your own turn, up to three offers. Coins, deeds and flares can be swapped, and both sides must give something. Deeds in a district with lights cannot be traded.
10. **The tide.** Every few rounds all tolls rise by a further 25%. This is the main thing that stops a game dragging.
11. **Night Fair purse (house rule, on by default).** Dues, fees and card fines collect there. Whoever lands there takes it all.
12. **Debts.** If you cannot pay but could by selling and pawning, the game waits for you. If even that is not enough you run aground: lights are sold at half price, and your coins, deeds and flares go to the captain you owed. If you owed the harbour, the deeds go back on sale. A card that charges several captains settles them one at a time.
13. **Ending.** Last captain afloat, or the largest fortune at the round limit, or at the end of the round in which someone reaches the target. Fortune is coins, deeds at price (half if pawned) and lights at cost. Ties go to whoever holds more coins.

| Length | Rounds | Tide rises every | Free deeds |
|---|---|---|---|
| Quick | 12 | 3 | 2 |
| Standard | 20 | 4 | 1 |
| Fortune race | up to 30, or first to 4,000 | 4 | 1 |
| Last afloat | no limit | 5 | 0 |
