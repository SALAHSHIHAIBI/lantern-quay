// What the two commentators say. F is Mr Finch, who watches the players as if they were wildlife. D is Don Ricco, who believes he owns the board.
// Every line is a recording in talk/, named after its words by `clip` in contract.ts. A changed line needs a new recording: see talk/README.md.
import type { Talk } from '../../client/contract.ts';
import adults from './adults.ts';

const F = (text: string) => ({ who: 0, text }), D = (text: string) => ({ who: 1, text });
const talk: Talk = {
  names: ['Mr Finch', 'Don Ricco'], adults,
  /** For anybody. */
  any: {
    start: [
      [F('Evening falls on the board. The investors have gathered, bright-eyed, and hopelessly underprepared.'), D('They look rich. I like them already.')],
      [F('Here they come. Full of hope, and none of them has read the small print.'), D('There is no small print. I ate it.')],
      [D('Welcome, welcome. Everything you see is for sale. Except the exit.'), F('The door has been locked. Nobody has noticed yet.')],
    ],
    buy: [
      [D('Good street. Quiet neighbours. I made sure of it.')],
      [D('You bought it? Without looking inside? Good. Do not look inside.')],
      [D('Smart. They are not making more streets. I checked with the man who makes streets.')],
      [D('Congratulations. The keys are under the mat. The mat is not included.')],
    ],
    auction: [
      [D('So, who wants it? Do not look at him. Look at me.'), F('A remarkable display. Each bidder puffs itself up, with money it does not have.')],
      [D('An auction! My favourite kind of argument.')],
      [D('Start low. Smile. And never scratch your nose. I once bought a bridge like that.')],
    ],
    bargain: [
      [D('For that price? Somebody call the police. No, wait. Do not call the police.')],
      [D('That is not a sale. That is a gift with paperwork.')],
    ],
    trade: [
      [F('A rare moment of cooperation between natural enemies. Both walk away convinced they have won.'), D('One of them is wrong. I will not say who. It is that one.')],
      [D('They shook hands. Count your fingers.')],
      [D('Good deal. Good for who, we find out later.')],
    ],
    refused: [
      [D('They said no. In my family, we hear this word only at weddings.')],
      [D('You insult them with this offer. Good. Now insult them a little less.')],
    ],
    house: [
      [D('Good bricks. I know, because this morning they were my bricks.')],
      [D('My cousin built this one. If the door falls off, that is a feature.')],
    ],
    third: [
      [F('Back again, to the very same street. Naturalists have a word for this. Lunch.'), D('Very loyal. We should name a parking space after them.')],
      [D('Same street, same face, same money. I am starting to feel like family.')],
    ],
    back: [
      [F('Observe. It is paying rent on a street it gave away with its own two hands.'), D('My friend. Next time you give something away, you call me first.')],
      [D('Wait, wait. You sold this street. And now you pay to stand on it? I need to sit down.')],
      [D('This is why I never sell. I lend. With a very friendly man standing next to you.')],
    ],
    tax: [
      [D('You paid it? The whole thing? They let you do that?')],
    ],
    debt: [
      [D('I can lend it. Small interest. Tiny. You will hardly notice until it is everything.')],
      [D('No money? No problem. Actually, a very big problem. I was being polite.')],
    ],
    mortgage: [
      [D('The bank? You could have come to me. Same money, better sandwiches.')],
      [D('They turn the card over. On the back, it says trouble.')],
    ],
    broke: [
      [D('I see more coins than this in a fountain.')],
      [D('Look at that wallet. So thin. Somebody feed it.')],
    ],
    rich: [
      [D('So much cash. In my business, we do not leave it on the table like this. It makes me emotional.')],
    ],
    free: [
      [D('Welcome home. We kept your place. Actually, we sold it.')],
      [D('Out already? In my day, we finished the soup.')],
    ],
    stay: [
      [D('Take your time. Nobody pays rent in there. This is the smartest move all night.')],
    ],
    quiet: [
      [D('Professor. Take a break. I do the talking now.'), F('A large male has approached the microphone. I shall remain perfectly still.')],
      [D('Nothing is happening. I do not like it. When nothing happens, somebody is thinking.')],
      [D('While we wait, does anybody want to buy a bridge? Is a good bridge. Nearly finished.')],
      [F('They have been here for some time now. Several have forgotten what daylight looks like.'), D('Daylight I can get you. How much do you want?')],
      [D('You know what this street needs? Fewer questions.')],
      [D('I look at this board and I see families, homes, dreams. All of it available monthly.')],
      [F('Don Ricco has offered me protection.'), D('Only from the rain. I was talking about the rain.')],
    ],
    rent: [
      [F('A great deal of money has just migrated south. It will not be returning in the spring.')],
      [D('Relax, relax. Everybody loses a little. You, you lose a lot.')],
      [F('Notice how it stands quite still, and pretends to be fine.')],
      [D('That is not rent. That is a robbery with a receipt. Beautiful.')],
      [F('The landlord has fed. It may not need to eat again until Thursday.'), D('I know landlords. They eat again in ten minutes.')],
      [F('And there it is. The small, high sound of a wallet closing for the last time.')],
      [D('You pay, you cry, you come back. This is what I call a good customer.')],
      [F('In the wild, this would be called an ambush. Here, it is called a tenancy.')],
      [D('Somebody get a chair. And then charge for the chair.')],
      [F('One is reminded that nature is cruel. Property is considerably worse.')],
      [D('Ouch. I felt that one in my own pocket. From the inside.')],
    ],
    jail: [
      [D('Is not so bad, jail. Free bed, and nobody asks for money. I call this a holiday.')],
      [F('Separated from the flock. The others will mourn it for almost a second.')],
      [F('In captivity, they often become quite philosophical. And terribly bored.')],
      [D('I know the guard. I know the cook. The soup, I cannot help you with the soup.')],
      [F('It went for a stroll, and returned with a criminal record.')],
    ],
    set: [
      [D('All of them? The whole colour? Now this is a person I have dinner with.')],
      [F('The territory is complete. From this point on, visitors are not guests. They are income.')],
      [D('Listen to that. That is the sound of everybody else getting nervous.')],
      [F('It has been collecting quietly, piece by piece. The others were busy arguing about who had the scissors.')],
    ],
    hotel: [
      [F('A hotel. The apex predator of the board. It does not hunt. It simply waits.'), D('Four towels, one pillow, and a bill like a telephone number.')],
      [D('A hotel! Finally, somewhere for people to stay while they cry.')],
      [F('Where there was a gentle meadow of small houses, there is now a lobby.')],
      [D('Breakfast is included. The floor is extra.')],
    ],
    out: [
      [D('I will send flowers. And a man to measure the house.')],
      [F('The others wait a respectful moment, and then divide its things.')],
      [D('Gone. So young. So badly invested.')],
      [F('The circle of life continues. This part of the circle is mostly paperwork.')],
    ],
    over: [
      [F('And so, only one remains. Magnificent, golden, and entirely without friends.'), D('Congratulations. Now, we talk about my percentage.')],
      [D('We have a winner! Everybody clap. Slowly. While I count the silver.'), F('And with that, the board falls quiet. Until somebody demands a rematch.')],
    ],
  },
  /** For one piece, in the order of `tokens`. */
  own: [
    { // Car
      call: D('I am talking to the Car.'),
      rent: [[F('The Car has run out of petrol, money, and excuses, in that order.')], [D('Hey, Car. That was not a toll road. That was my cousin.')]],
      jail: [[F('The Car has been clamped. It revs softly, in the dark.')]],
      out: [[F('The Car has rolled gently to a stop. Somebody has already taken the wheels.')]],
    },
    { // Boat
      call: D('I am talking to the Boat.'),
      rent: [[F('The Boat is taking on water. And letting out money.')]],
      jail: [[D('They put the Boat in jail. How? The door is this big.')]],
      set: [[F('The Boat has found a harbour of its own. It has already put up a barrier.')]],
      out: [[F('The Boat slips quietly beneath the surface. It leaves behind a few bubbles, and a parking fine.')]],
      over: [[F('Against all odds, and most of physics, the Boat has come in.')]],
    },
    { // Hat
      call: D('I am talking to the Hat.'),
      rent: [[F('There goes most of the Hat\'s money. It was kept, rather predictably, under the Hat.')], [D('The Hat pays. I take my hat off. Then I check who is wearing it.')]],
      jail: [[F('The Hat has been taken inside. It is, at least, good manners.')]],
      set: [[D('The Hat has the whole set. From here, it only needs a head.')]],
      out: [[F('The Hat has been swept away by a light breeze, and four outstanding bills.')]],
      over: [[F('The Hat has won. We must all, I am afraid, take ourselves off to it.')]],
      third: [[D('I like the Hat. Always the same street. Next time I put out a hook.')]],
    },
    { // Teapot
      call: D('I am talking to the Teapot.'),
      rent: [[F('The Teapot has been poured out, right down to the leaves.')], [D('The Teapot is boiling. At that price, I would boil too.')]],
      jail: [[D('The Teapot, in jail. Finally, somebody who can fix the soup.')]],
      set: [[F('The Teapot now holds a full set. With matching saucers, one assumes.')]],
      out: [[F('The Teapot has gone cold. It will be missed, chiefly at about four o\'clock.')]],
      over: [[D('The Teapot wins! One cup for me. Put it on somebody else\'s bill.')]],
    },
    { // Bell
      call: D('I am talking to the Bell.'),
      rent: [[F('The Bell has been struck, quite hard, in the savings.')]],
      jail: [[F('The Bell is in solitary confinement. The other prisoners insisted.')]],
      set: [[F('The Bell controls the whole street now. The neighbours have bought curtains, and earplugs.')]],
      out: [[F('The Bell has rung for the last time. It was, to be fair, rather flat.')]],
      over: [[D('The Bell wins! Everybody heard it. Everybody in the next town heard it.')]],
      third: [[D('The Bell again. You do not even have to ring. We know it is you.')]],
    },
    { // Duck
      call: D('I am talking to the Duck.'),
      rent: [[F('The Duck appears calm above the water. Below, its bank balance is paddling furiously.')], [D('The Duck pays in full. Usually with bread.')]],
      jail: [[F('The Duck has been separated from the flock. It insists it was only resting its eyes.')]],
      set: [[D('The Duck has everything in a row. I have waited all night to say this.')]],
      out: [[F('The Duck has flown south, with great dignity, and no forwarding address.')]],
      over: [[F('The Duck has won. Science has no explanation, and has asked to be left alone.')]],
    },
    { // Crown
      call: D('I am talking to the Crown.'),
      rent: [[F('The Crown does not carry money. It is discovering that this is not a defence.')]],
      set: [[F('The Crown has annexed the entire street. A small flag has been issued to each drain.')]],
      out: [[F('The monarchy has fallen. It was a short reign, and most of it was rent.')]],
      over: [[D('Congratulations to the Crown. Now, we talk about my percentage.')]],
    },
    { // Umbrella
      call: D('I am talking to the Umbrella.'),
      rent: [[F('The Umbrella was built for a shower. This, I fear, was a flood.')], [D('Umbrella, you cover everybody from the rain. Nobody covers you from the rent.')]],
      set: [[F('The Umbrella now covers the whole street. Standing under it costs extra.')]],
      out: [[F('The Umbrella has turned inside out. It was brave, and it was nine pounds ninety-nine.')]],
      over: [[F('The Umbrella has won. It has saved everything for a rainy day, including our money.')]],
    },
  ],
  /** For whoever keeps the others waiting. Don Ricco starts friendly, and gets less so. */
  nudge: {
    roll: [[
        [D('The dice are right there. They do not bite.')],
        [D('Roll the dice, my friend. The street is waiting.')],
        [D('Is your turn. Pick up the dice, and pretend you have a plan.')],
        [D('Roll the dice. They do not roll themselves. I have asked.')],
      ], [
        [D('Still thinking? It is two dice. There is nothing to think about.')],
        [D('We are waiting for the dice. My coffee is already cold.')],
      ]],
    end: [[
        [D('You are finished, yes? So end your turn, and let the others lose some money.')],
        [D('Finish your turn, my friend. The next customer is waiting.')],
        [D('Very nice turn. Beautiful. Now end it.')],
        [D('If you are done, end your turn. I promise not to cry.')],
      ], [
        [D('Your turn is finished. Everybody knows this. Only you do not know this.')],
        [D('Finish your turn. These people have families.')],
      ]],
    late: [[
        [D('I am a patient man. This is what I tell the judge.')],
        [D('Take your time. I charge by the minute.')],
        [D('I have seen buildings go up faster than this. Legal ones.')],
      ], [
        [D('I was a young man when this turn began.')],
        [D('Somebody check if this one is still breathing.')],
        [D('That is it. I am sending my nephew. He is slow, but he is faster than you.')],
        [D('Please. I am begging. And I never beg.')],
      ]],
  },
};
export default talk;
