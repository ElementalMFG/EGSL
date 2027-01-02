import 'server-only'
import { createHash } from 'node:crypto'
import { COMMON_HASHES } from '@/lib/auth/common-password-hashes'
import { checkPasswordShape, isLargeShare, type PasswordFault } from '@/lib/auth/password'

// A one is read as i and as l.
const LOOKALIKES = [
  { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' },
  { '0': 'o', '1': 'l', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'l' },
].map((table) => new Map(Object.entries(table)))

const translate = (text: string, table: Map<string, string>) =>
  Array.from(text, (sign) => table.get(sign) ?? sign).join('')

// `$unshine` and `trustno1`: this many signs beside the letters may belong to the word.
const MAX_EDGE = 4

const isListed = (text: string) =>
  COMMON_WORDS.has(text) || COMMON_HASHES.has(createHash('sha256').update(text).digest('hex'))

/** True for a listed password, and for a listed word with digits, signs or repeats around it. */
function isCommon(password: string): boolean {
  if (isListed(password)) return true

  const start = password.search(/\p{L}/u)
  if (start < 0) return false
  const end = password.replace(/\P{L}+$/u, '').length
  for (let from = start; from >= Math.max(0, start - MAX_EDGE); from -= 1) {
    for (let to = end; to <= Math.min(password.length, end + MAX_EDGE); to += 1) {
      const word = password.slice(from, to)
      // A word that is a small part of a strong password does no harm.
      if (!isLargeShare(word.length, password)) continue
      if (isListed(word) || LOOKALIKES.some((table) => isListed(translate(word, table)))) return true
    }
  }

  const core = password.slice(start, end)
  // `dragonnnnnn`, but also words that end in a double letter.
  const shortened = [core.replace(/(.)\1+$/u, '$1'), core.replace(/(.)\1+$/u, '$1$1')]
  if (isLargeShare(core.length, password) && shortened.some(isListed)) return true

  // `password-password.1` is one word; two different words are a fair start of a passphrase.
  const words = password.split(/\P{L}+/u).filter(Boolean)
  const [first = ''] = words
  return (
    words.every((word) => word === first) &&
    isLargeShare(words.length * first.length, password) &&
    isListed(first)
  )
}

/** The reason to refuse a new password, or null. The server decides with this one (FR-009). */
export function checkPassword(password: string, email: string): PasswordFault | null {
  return checkPasswordShape(password, email) ?? (isCommon(password.toLowerCase()) ? 'common' : null)
}

// This list and the one in common-password-hashes.ts are made from
// xato-net-10-million-passwords-1000000.txt of SecLists (https://github.com/danielmiessler/SecLists,
// read on 2027-01-01): passwords of old leaks, the most used first. This repository is public, so only
// single words and names of 4 to 11 letters are readable here. Obscene words, and the entries that
// have digits or 12 and more letters, among which are full names, are in the other file as hashes.
//
// MIT License. Copyright (c) 2018 Daniel Miessler. Permission is hereby granted, free of charge, to any
// person obtaining a copy of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights to use, copy, modify,
// merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to
// whom the Software is furnished to do so, subject to the following conditions: The above copyright
// notice and this permission notice shall be included in all copies or substantial portions of the
// Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING
// BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
// NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR
// OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
// CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

/** The 5000 most used words: refused with digits, signs or repeats around them. */
const COMMON_WORDS = new Set(
  `
aaaa aaaaa aaaaaa aaaaaaa aaaaaaaa aaliyah aardvark aaron abbott abby abcd abcde abcdef abcdefg abcdefgh
aberdeen abgrtyu abigail abnormal abraham abrakadabra absolut absolute abstr access accord account achilles
achtung action active adam adams adgjmptw adidas admin admiral adonis adrian adriana adrienne adult adults
aezakmi africa again aggies aikido airborne airbus airforce airplane airport airwolf akira alabama aladin
alan alaska albany albatros albert alberto albina albion alejandr alejandro aleksandr aleksandra aleksey
alenka alessandro alex alexalex alexande alexander alexandr alexandra alexey alexia alexis alfa alfred
alfredo alibaba alice alicia alien aliens alina alisha alison alissa allan allen alliance allison allmine
allsop allstar almond aloha alone alpha alphabet alpine altima alucard always alyssa amadeus amanda amateur
amateurs amazing amazon amber amelia america american amerika amigo amsterda amsterdam anaconda anakin
anarchy anastasia anders andersen anderson andre andrea andreas andrei andres andrew andrey andromed
andromeda andy anfield angel angela angelica angelina angelo angels angie angus anhyeuem animal animals
anime anita anna annabell anne annette annie annika answer anthony anthrax antoine anton antoni antonio
anubis anything apache apollo apple applepie apples april aptiva aquarius aragorn arcadia archer archie
argentina ariana arizona arjay arlene armada armagedon armani army arnold arrow arrows artem artemis artemka
arthur artist artur arturo asasas asdasd asdasdasd asddsa asdf asdfasdf asdfg asdfgh asdfghj asdfghjk
asdfghjkl asdfjkl asdfzxcv asdzxc ashlee ashleigh ashley ashton asia asian aspire aspirine asterix astrid
astro astros athena athens athlon atlanta atlantic atlantis atomic attack attila attitude aubrey auburn
audrey august augusta augustus aurora aussie austin australi australia autumn avalanch avalon avatar avenger
avenue aviation awesome azamat azerty azsxdc azsxdcfv baba babe babies baby babybaby babyblue babyboy
babydoll babyface babygirl babylon babylove bacardi bacchus back backdoor backup bacon badboy baddog badger
badman baggins baggio bagira bailey baker balance baldwin ball baller ballin balloon balloons balls bambam
bamboo banana bananas banane bandit bang bangbang banger bangkok bank banker banner banshee banzai barbados
barbara barber barbie barcelon barcelona barefoot barker barkley barnes barney baron barrett barron barry
barsik bart bartman barton basebal baseball basket basketba basketball basset batman battery battle baxter
bayern bbbb bbbbb bbbbbb bbbbbbbb bcfields beach beaches beacon beagle beamer bean beanie beans bear
bearbear bearcat bearcats beardog bears beast beastie beatle beatles beatrice beautifu beautiful beauty
beavis because becker beckham becky beefcake beemer beer beerbeer beerman beetle believe belinda bell bella
belle bender benfica beng bengals benjamin bennett benny benson bentley beowulf beretta berger bergkamp
berkeley berlin bermuda bernard bernie bert bertha bertie bessie beta beth bethany better betty beverly
bhbirf bian bianca biao bicycle bigballs bigbear bigben bigbig bigbird bigblock bigblue bigboss bigboy
bigcat bigdaddy bigdog bigfish bigfoot bigger biggie biggles bigguy bigmac bigman bigmike bigmoney bigone
bigred bigtime bigtit bike bikini bilbo bill billie billy billyboy bimmer bing bingo biology bird birdie
birdman birthday biscuit bishop bitter bizkit blabla blablabla black blackbir blackcat blackdog blackhaw
blackie blackjac blackjack blackman blackout blacks blacky blade blades blahblah blake blam blast blaster
blaze blazer blessed blessing blizzard blood bloody blossom blow blue bluebird blueblue blueboy bluedog
blueeyes bluefish bluemoon blues bluesky boat bobafett bobbie bobbob bobby bobcat bobo bobobo boeing bogart
bogdan bogey bohica bologna bolton bombay bomber bombers bonbon bond bone bonehead bones bonita bonjour
bonkers bonnie bonsai booger boogie booker bookworm boom boomboom boomer booster bootie boots boozer
borabora boricua boris borussia bosco boss bossman boston bottle bottom bounce bounty bowler bowling bowser
bowwow boxer boxers boxing boxster boys brad bradford bradley brains brandi brando brandon brandy brasil
braves bravo brazil breeze brenda brendan brent brett brewer brewster brian briana brianna bridge bridget
bright brighton brigitte bristol british britney brittany brittney broadway brodie broken broker bronco
broncos bronze brooke brooklyn brooks brother brothers brown brownie browning browns bruce brucelee bruins
bruno brutus bryan bryant bubba bubbas bubble bubbles buck bucket buckeye buckeyes buckshot budapest buddah
buddha buddie buddy buddyboy budlight budman budweise buffalo buffett buffy builder bull bulldog bulldogs
bullet bullfrog bulls bullseye bummer bumper bunker bunnies bunny burger burrito burton bush bushido
business buster butch butcher butler buzz buzzard byteme cabbage cabron cactus cadillac caesar caitlin
calgary calico caliente californ california caligula callaway callie callum calvin camaro cambiami camel
camelot camels camera cameron camila camilla camille campbell camper canada canadian cancel cancer cancun
candace candice candle candy candyman cang cannon canon cantona canyon capital capone caprice capslock
captain caramel caravan carbon card cardinal cards carina carl carla carlito carlitos carlo carlos carlton
carmel carmen carnage carol carole carolin carolina caroline carolyn carpedie carpet carrera carrie carrot
carson carter cartman cartoon casanova cascade caserta casey cash casino casper cassidy cassie castle castro
catalina catcat catdog catfish catherin catherine cathy catman cats cattle catwoman caught cavalier caveman
ccbill cccc ccccc cccccc cccccccc cdtnbr cdtnkfyf cecilia cedric celeb celeron celeste celica celine celtic
celtics ceng center central century cerberus cessna cfitymrf cgfhnfr chacha chad chai chainsaw chair
chambers champ champion champs chan chance chandler chanel chang change changed changeme channel chantal
chao chaos charger chargers charity charlene charles charley charli charlie charlott charlotte charlton
charly charmed charter chase chaser cheater check checkers cheech cheeks cheers cheese cheetah chef chelsea
chemical cheng cherokee cheryl chester chevelle chevrole chevrolet chevy chewie cheyenne chiara chicago
chichi chicken chickens chicks chico chief chiefs children chilli chillin chilly chimera china chinook chip
chipmunk chipper chippy chivas chloe chocolat chocolate choice chong choochoo chopin chopper chou chris
chrisbln chriss chrissy christ christia christian christie christin christina christine christma christmas
christop christopher christy chrome chronic chrono chrysler chuai chuang chubby chuck chuckie chuckles
chucky chui chun chunky chuo church ciccio cicero cigar cigars cinder cindy cinema cinnamon circle circus
citadel citizen city civic cjkysirj cjkywt claire clancy clapton clarence clarinet clark classic classics
claude claudi claudia claudio clay claymore clayton clemson cleo clevelan clifford climber clinton clipper
close cloud clouds clover clown clowns club coach cobain cobalt cobra cobras cocacola coco coconut codered
cody coffee cohiba coke coldbeer coleman colleen college collin collins colnago colombia colonel colorado
colors colton coltrane columbia columbus comanche combat comedy comet comfort comics command commando common
company compaq compton compute computer concord concorde concrete condor confused cong connect conner connie
connor conover conrad consumer contact content contest control cookie cookies cool coolcool cooldude cooler
coolguy coolio coolman coolness cooper copper corey corleone corndog cornell corolla corona corrado corsair
corvette cosmic cosmo cosmos cosworth cottage cotton coucou cougar cougars counter country county courage
courtney coventry cowboy cowboys coyote crack craig cramps crash crawford crazy crazybab cream creamy
creation creative creature credit cricket criminal crimson cristian cristina critter crjhgbjy cross crow
cruise cruiser crunch crusader crusher crysis crystal cthtuf cthulhu cthutq ctrhtn cuan cubbies cubswin
cuddles cupcake curious curtis custom customer cutter cxfcnmt cyber cyclone cyclops cygnus cynthia cypress
dabears dada dadada daddy daemon daewoo dagger daisy dakota dale dalejr dallas dalshe dalton damage damian
damien dammit dana dance dancer dancing dandan dang danger danie daniel daniela daniele danielle daniil
danila danni danny dannyboy dante danzig daphne darius dark darklord darkman darkness darkside darkstar
darlene darling darrell darren darryl darwin dave david davide davids davidson davis dawg dawn dawson dayton
daytona dbrnjh dbrnjhbz dddd ddddd dddddd ddddddd dddddddd deacon dead deadhead deadman deadpool dean deanna
death debbie deborah december deedee deejay deep deeper deer defender defense defiant deftones delete
delight delilah dell delphi delta deluxe demo demon demons denali deng denis denise deniska dennis denver
depeche derek derrick descent desert design designer desire desiree deskjet desmond destin destiny destroy
detroit deutsch devil devildog devils dexter dfcbkbq dfkthbz dfkthf dfktynbyf dfvgbh dharma diablo dialog
diamond diamonds dian diana diane dianne diao diego diehard diesel dietcoke dieter digger diggler digimon
digital dilbert dillon dima dinamo dindom ding dingdong dino dinosaur direct director dirtbike dirty
discover disney diver divine diving divorce dixie dkflbckfd dkflbvbh doberman doctor dodge dodger dodgeram
dodgers dododo dogbert dogboy dogcat dogdog dogfood dogg dogger doggie doggy doghouse dogman dogs doitnow
dollar dollars dolly dolores dolphin dolphins domain dominic domino donald dong donkey donna donnie donovan
donuts doobie doodle doodoo doofus doogie dookie doomsday door dorian dorothy dotcom dottie double doudou
doug doughboy douglas down download downtown dracula drago dragon dragonba dragonball dragons dragoon drake
drakon dream dreamer dreams drew drive driver drizzt droopy drowssap drpepper drummer dthjybrf duan dublin
ducati duchess duck duckie dude dudedude dudley duke duncan dundee dupont durango duster dustin dusty dutch
dutchess dwayne dwight dylan dynamite dynamo dynasty eagle eagles earnhard earth easter eastern eastside
eastwood easy ebony eclipse eddie edgar edison eduard eduardo edward edwards eeee eeeee eeeeee eeyore eileen
einstein ekaterina elaine eldorado eleanor electra electric electro electron element elena elephant eleven
elijah elite elizabet elizabeth elizaveta ellie elliot elliott elvira elvis elwood emerald emerson emilia
emily eminem emma emmanuel emmitt empire energy engage engine engineer england english enigma enjoy enrico
enter enterme enterpri enterprise entropy epsilon eraser eric erica ericsson erik erika erin ernest ernie
escape esther estrella eternal eternity eugene eureka europa europe evan evelyn everest everett everton
evolution excalibu excalibur exodus exotic explorer express extreme fabian fabric face faith faithful falcon
falcons fallen fallout family famous fandango fang fantasia fantasy farley farmer farscape farside fashion
fast fastball faster fatboy fatcat father fatima fatman fatty feather february federal federico feet felicia
felipe felix female fender feng fenway fergie fergus ferguson fernand fernando ferrari ferret ferris fester
festival ffff fffff ffffff ffffffff fghtkm fgtkmcby fiction fidelio fiesta figaro fight fighter filter
filthy finance finger fingers finish fire fireball firebird firefire firefly firefox fireman firewall first
fischer fish fishbone fisher fishes fishhead fishin fishing fishman fitness five fktrcfylh fktrcfylhf
fktrctq flames flamingo flanker flash flatron fletch fletcher flexible flight flipper floppy florence
florian florida flounder flower flowers floyd fluffy flyboy flyers flyfish flying focus foobar food foot
footbal football force ford forest forever forfun forget forgot format formula forrest forsaken fortuna
fortune forum forward foryou fossil foster fountain fowler foxtrot foxy france frances francesc francesco
francis franco francois frank frankie franklin franky fraser freak freaks freaky freckles fred freddie
freddy frederic fredfred free freebird freedom freefree freeman freeuser freeway freeze french fresh friday
friend friendly friends fright frisco frisky fritz frodo frog frogger froggy frontier frost frosty frozen
fubar fugazi fulham fullmoon function funfun funny funtime fusion futbol future fuzzy fyfcnfcbz fylhtq
fytxrf fyutkbyf gabrie gabriel gabriela gabriell gadget galaxy galina galore gambit game gameboy gamecube
gameover games gandalf ganesh gang gangsta gangster garage garbage garcia garden garfield gargoyle garion
garrett gary gasman gaston gateway gator gatorade gators gawker gbhfvblf gbpltw gegcbr geheim gemini gene
general genesis geneva geng genius geoffrey georg george georgia gerald gerard german germany geronimo
gertrude gesperrt getmoney getout getsome gfhjkm gggg ggggg gggggg gggggggg ghbdtn ghbdtnbr ghblehjr ghetto
ghjcnj ghjcnjnfr ghost ghostrider ghosts giant giants gibson gidget gilbert gilles gillian ginger giorgi
giorgio giovanni giraffe girl girls giuseppe gizmo gizmodo gjkbyf glacier gladiator glenn global gloria
glory gmoney goalie goat goaway gobears goblin goblue gobucks goddess godfathe godfather godsmack godzilla
gofish goforit gogo gogogo goirish goku gold golden goldfish goldie goldstar goldwing golf golfball golfer
golfgolf golfing goliath gollum gonavy gong gonzalez gonzo goober good goodboy goodbye goodluck goodman
goodtime goofy google gooner goose gopher gordon gore gorgeous gorilla gotcha goten gothic govols grace
gracie graham grande grandma granny grant graphics grateful grease great greatone greece green greenbay
greenday greene greens greg gregor gregory gremlin grendel gretchen gretzky griffey griffin gringo grizzly
gromit groove groovy groucho groups grover grumpy guai guang guardian guest guiness guinness guitar guitars
gundam gunnar gunner gunners gunther gustav guyver gypsy habibi hack hacked hacker haggis haha hahaha
hahahaha hailey hairy halflife halifax hallie hallo hambone hamburg hamilton hamish hamlet hammer hammers
hammond hampton hamster handsome handyman hang hank hanna hannah hannibal hans hansen hansolo happiness
happy happyday hard hardon hardrock hardware harley harmony harold harper harris harrison harry harvard
harvest harvey hassan hastings havana havefun hawaii hawaiian hawk hawkeye hawkeyes hayabusa hayden hayley
head health heart hearts heat heater heather heaven heckfy hector hedgehog hehehe heidi heineken helen
helena helene hell hellboy hellfire hello helloo hellos hellyeah helmet help helpme hendrix heng henry
herbert herbie hercules here heritage herman hermes heroes hershey hesoyam hewlett heyhey heynow hhhh hhhhhh
hhhhhhhh hidden higgins high highheel highland highway hihihi hill hillary hilton hiphop hippie history
hithere hitman hjccbz hjvfirf hobbes hobbit hockey hohoho hokies holden holiday holidays holland hollow
holly hollywoo hollywood holmes home homeboy homer homerj homers homerun honda hondas honey hong hongkong
hookem hookup hooligan hooper hoosier hoosiers hootie hoover hope hopeful hopeless hopper horizon hornet
hornets horse horses hotbox hotdog hothot hotone hotred hotrod hotshot house houses houston hover howard
howdy huai huang hubert hudson hughes hummer hungry hunt hunter hunting hurley hurrican husker huskers
huskies hyperion iamgod ibanez iceberg icecream icehouse iceman idiot idontkno idontknow idunno iforgot igor
iguana ihateyou iiii iiiiii ijrjkfl illini illinois illusion iloveme iloveu iloveyo iloveyou imagine imation
immortal impact impala imperial incubus india indian indiana indians indigo infantry inferno infiniti
infinity ingrid insane insanity insert inside insomnia inspiron integra intel internet intrepid intruder
inuyasha iomega ipswich ireland irina irish irishman ironman isaac isabel isabella isabelle isaiah iscool
island islander israel istanbul italia italian itsme ivan ivanov ivanova iverson iwantu jabroni jack jackal
jackie jackjack jackpot jackson jacob jacobs jacques jade jagger jaguar jake jakejake jamaica james jamesbon
jameson jamie jammer jammin jane janet janice janine january japan japanese jared jarhead jarvis jasmin
jasmine jason jasper java javier jaybird jayden jayhawk jayhawks jayjay jayson jazz jazzman jean jeanette
jeanne jedi jeep jeff jefferso jeffery jeffrey jelly jellybea jenkins jenn jenna jennie jennife jennifer
jenny jensen jeremiah jeremy jericho jerome jerry jersey jess jesse jessic jessica jessie jester jesus
jethro jets jetski jewels jezebel jiang jiao jiggaman jill jillian jimbo jimbob jimjim jimmie jimmy jing
jingle jiong jjjj jjjjj jjjjjj jjjjjjjj jktymrf joanna joanne jockey joejoe joey johann johanna johannes
john johnboy johndeer johnjohn johnny johnson jojo jojojo joker jokers jonathan jones jonjon jorda jordan
jose joseph josh joshua journey joyjoy jrcfyf juan juanita jubilee judith judy juice juicy julia julian
julie julien juliet juliette julius july jump jumper june junebug jungle junior jupiter justdoit justice
justin justine justme juventus kahuna kaiser kaitlyn kakashka kaktus kamikaze kamila kang kangaroo kansas
karate karen karin karina karma karolina kashmir kasper katana katarina kate katerina katherin katherine
kathleen kathryn kathy katie katrin katrina kawasaki kayla kaylee keegan keenan keeper keith keller kelley
kellie kelly kelsey kendall kendra keng kennedy kenneth kenny kenshin kentucky kenwood kenworth kermit kevin
keyboard keystone keywest kfhbcf kicker kidrock kids kiki kilroy kimber kimberly kinder king kingdom
kingfish kingkong kingpin kingston kipper kirby kirill kirk kirsten kirsty kiss kisses kissing kisskiss
kissme kitchen kitkat kitten kittens kitty kittycat kittykat kjkszpj kjrjvjnbd klaster kleopatra klingon
knickers knicks knight knights knopka kodiak kokoko kolobok komodo kong kool korn koroleva koshka kosmos
kostya kotaku kotenok kramer krasotka kris krishna krista kristen kristi kristin kristina kristine kristy
krusty krypton krystal ktyjxrf kuai kuang kume kungfu kyle labrador labtec lacrosse ladies lady ladybug
laguna lakers lakota lala lalala lalalala lambert lamer lamont lance lancelot lancer landon lang lansing
laptop larisa larry laser lassie lasvegas latin latina latinas latino laura laurel lauren laurence laurent
laurie lawrence lawyer lazarus leader leanne leather ledzep leelee legacy legend legion legolas lemon
lemonade lemons lena leng lennon lenny leon leonard leonardo leonid leopard lesley leslie lespaul lestat
lester letmein letsgo letter lewis lexmark lexus liang liao liberty library life lifehack lifetime light
lighter lightnin lightning lights lilian lillian lilly lincoln linda lindros lindsay lindsey ling lion
lionel lionking lions lips lipstick liquid lisa lisalisa lithium little live liverpoo liverpool living
lizard lizzie lkjhgf lkjhgfdsa llll llllll llllllll loaded lobster loco logan logitech lokomotiv lola
lolipop lollipop lollol lollypop lolo lololo london lonely lonestar lonewolf long longbow longdong longhorn
longjohn look looker looking looney looser lord lorenzo lori lorraine loser losers lost lottie lotus loud
louie louis louise loulou love lovebug loveit loveless lovelife lovelove lovely loveme lover lovers loveyou
loving lowrider ltybcrf luan lucas lucifer lucille lucky luckydog lucy ludmila ludwig luis luke lulu lumber
luther lvbnhbq lynn macdaddy machine mack macross madcat madden maddie maddog madeline madina madison madman
madmax madness madonna madrid maestro magazine magelan maggi maggie maggot magic magical magician magick
magicman magnet magnolia magnum magnus magpie maiden mail mailman majestic major makaveli maksim maksimka
malaka malcolm malibu malina mallard mallory malone mama mamama mamamama mamapapa manager manchest
manchester mancity mandarin mandingo mandy mang mango maniac manila mankind manman manning manolo manowar
manson mantis manuel manuela manutd maradona marathon marc marcel marcello march marcia marco marcos marcus
margaret margarita mari maria mariah marian mariana marianna marianne marie marika marilyn marin marina
marine mariners marines marino mario marion mariposa marisa marissa marius mark marker market markiz markus
marlboro marlene marley marlin marlon married mars marsha marshall martha martin martina martine martinez
martini marty marvel marvin mary maryann maryland masamune mason massage massimo massive maste master
masters matador mathew matilda matrix matt matteo matthew matthews mattie mature maureen maurice maverick
maxell maxim maxima maxime maximum maximus maxine maxmax maxwell maxx mayday mayhem maynard mazda mckenzie
mclaren meagan meat meatball meathead meatloaf mechanic media medic medical medicine medion medusa megadeth
megaman megan megatron meghan meister melanie melinda melissa mellon mellow melody melvin member meme mememe
memorex memory memphis menace meng meowmeow mephisto mercedes mercury meredith meridian merlin merlot
mermaid mersedes metal metallic metallica method mets mexican mexico miami mian miao michae michael michaela
micheal michel michele michell michelle michigan mickey micro microlab micron microphone microsof microsoft
midget midnight midway mighty miguel mihail mike mikemike mikey milan milana milano milena miles military
milk milkman miller millie million millions millwall milo milton mimi mine minecraft ming minime minnie
miracle mirage miranda miriam mirror misery misfit misfits misha mishka mission missouri missy mister
mistress misty mitch mitchell mittens mmmm mmmmm mmmmmm mmmmmmmm mnbvcx mnbvcxz mobile model models modena
mohamed mohammed mojo mollie molly mollydog moloko molson mommy momo momomo momoney monaco monalisa monarch
monday mondeo money moneyman moneys mongoose monica monika monique monitor monke monkey monkeybo monkeys
monopoly monroe monster monsters montana monte montreal monty moocow mookie moomoo moon moonbeam moondog
moonlight moose mordor more moreno morgan moritz morning morpheus morris morrison mortal mortgage mortimer
moscow moses moskva mother motherlode motion motley motorola mountain mouse mouth movie movies mozart
mudvayne mulder mullet multiplelo munchkin muppet murder murphy murray musashi muscle muscles mushroom music
musica musicman mustafa mustang mustangs mustard mybaby mygirl mykids mylife mylove myname mypassword myself
mystery mystic nadine namaste nancy nang nanook napoleon napoli napster naruto nascar nasty nastya natali
natalia natalie natasha nathalie nathan nation national natural nature nebraska nellie nelson nemesis neng
neptune netscape network nevada nevermind newbie newcastl newlife newman newport news newton newyork nextel
nfnmzyf nfytxrf nguyen niang niao nice niceguy nicholas nick nickel nicol nicola nicolas nicole night
nightmare nights nike nikita nikitos nikki nikola nikolay nimbus nimrod nina niners ning ninja ninjas
nintendo nipper nirvana nissan nitram nitro nnnnnn nobody noelle nofear nokia nolimit nomore none nong
nonono noodle noodles normal norman north northern norton norway norwich nothing nova novell november
ntktajy nuan nugget nuggets number nurses nutmeg nuts nutter nuttertools nygiants nyjets nylons nymets
oakland oakley oasis oatmeal obelix obiwan oblivion ocean oceans october odessa office officer ohyeah oilers
oklahoma okokok oksana oldman oleg olesya olga oliver olivia olivier omega onelove onetime onetwo online
onlyme oooo oooooo open openup operator optimus oracle orange oranges orchid oregon orient original orioles
orion orlando oscar osiris othello otto outkast outlaw over overlord oxford ozzy pablo pacers pacific
packard packer packers pacman paddle padres paint paintbal paintball painter pakistan palace paladin
pallmall palmer paloma pamela panama panasoni panasonic pancho panda pandora pang pantera panther panthers
pants panzer papa paper paradise paradox paranoid paris park parker parola parrot partner party pascal
passat passion passme passport passwd passwor password passwords passwort pasword patches patience patric
patrice patricia patrick patriot patriots patton patty paul paula paulie paulina pauline pavel pavilion
pavlov payton pdtplf peace peach peaches peanut peanuts pearl pearljam pebbles pedro peekaboo peewee pegasus
pelican pencil penelope peng penguin penguins penny pentium people pepe pepito pepper pepsi perfect persik
person personal pete peter peterpan peters peterson petra petrov peugeot peyton phantom pharmacy pheonix
phil philip philippe philips phillies phillip phillips philly phish phoebe phoenix phone photo photos phpbb
pian piano pianoman piao piazza picard picasso piccolo pickle pickles pickup pics picture pierce pierre
piggy piglet pikachu pillow pilot pinball pineappl pineapple ping pingpong pinhead pink pinkfloy pinkfloyd
pinky pioneer pipeline piper pippen pippin pippo piramida pirate pirates pisces pistol pistons pitbull
pixies pizza pizzas placebo planet plasma plastic platinum platypus play player players playing playstat
playstation playtime please pleasure plumber pluto plymouth pobeda pocket poetry poipoi poison poiuy poiuyt
poiuytrewq pokemon poker poland polaris police polina polly polo polopolo polska pompey poncho pontiac pony
poochie poodle pooh poohbear pookie pool poop pooppoop pooter popcorn popeye popo popopo popper poppop poppy
porkchop porsche porter portland portugal poseidon positive possum postal postman potato pothead potter
powder powell power powers pppp ppppp pppppp pppppppp praise prayer preacher precious predator prelude
premier premium presario presiden president presley presto preston pretty primus prince princes princess
pringles printer prissy private privet prodigy profit project promise property prophet prowler proxy psycho
public puddin pudding puffin puffy pulsar pumpkin pumpkins punisher punk punkin punkrock puppet puppies
puppy pupsik purdue purple putter pyramid python qawsed qawsedrf qazqaz qazwsx qazwsxed qazwsxedc qazxsw
qazxswedc qazzaq qiang qiao qing qiong qqqq qqqqq qqqqqq qqqqqqq qqqqqqqq quality quan quantum quartz
quattro queen queenie queens quest quincy qwaszx qweasd qweasdzxc qweqwe qweqweqwe qwer qwerasdf qwerqwer
qwert qwerty qwertyu qwertyui qwertyuio qwertyuiop qwertz qwqwqw rabbit rabota race racecar racer racerx
rachael rachel racing radical radio radiohea radiohead rafael ragnarok raider raiders railroad rain rainbow
rainman raistlin ralph rambler rambo ramirez rammstein ramona ramones ramrod ramses ramsey rancid randall
random randy rang ranger rangers raptor raquel rascal rasputin rasta rastaman raven ravens raymond rayray
razz rbhbkk rctybz reader reading ready reagan reality really realmadrid reaper rebecca rebel rebels
reckless record records recovery redalert redbird redbull reddevil reddog reddwarf redfish redfox redhead
redhot redline redman redred redrose reds redskins redsox redwing redwings redwood reebok reflex reggie
regina register reload remember remote renata renault renee renegade reng rereirf rescue research resident
respect retired revenge review reynolds rfhbyf rfnthbyf rfrfirf rfrnec rhbcnbyf rhfcjnrf rhiannon rhino
rhjrjlbk rhonda rhtdtlrj ricardo rich richard richards richie richmond rick ricky rider rightnow riley
ripken ripley ripper ripple river rivers rjhjktdf rjirfrgbde rjntyjr rjycnfynby roadking roadrunn roadster
robbie robert roberta roberto roberts robin robinson robot robotech robotics rochelle rock rocker rocket
rockets rockford rockhard rockies rockon rocks rockstar rocky rodman rodney roger rogers roland roller
rolling rolltide roman romance romano romans romashka romeo romero rommel ronald ronaldo rong ronnie rookie
rooney rooster rootbeer roscoe rose rosebud rosemary rosie rotten rover rovers roxanne royal royals rrrrrr
rtyuehe ruan rubber rubble ruby rudy rufus rugby rules rulez runescape runner running rupert rush ruslan
russell russia russian rustam rusty ryan sabbath sabina sabine sabres sabrina sacred sadie safari safety
sahara sailboat sailing sailor saint saints sairam saiyan sakura salamander salasana saleen sally salmon
salome salomon salvador samantha samara samiam sammie sammy sampson samsam samson samsun samsung samtron
samuel samurai sanchez sancho sander sanders sandiego sandman sandra sandro sandwich sandy sanfran sang
sanity santa santafe santana santiago santos sapper sapphire sara sarah saratoga sasasa sascha sasha sassy
sasuke satan satana saturday saturn sauron sausage sausages savage savanna savannah sayang scania scanner
scarface scarlet scarlett school science scooby scoobydo scoobydoo scorpio scorpion scotch scotland scott
scottie scotty scout scrabble scratch scream screen script scruffy scuba scully seadoo seahawks seamus sean
searay search season seattle sebastia sebastian second secret secrets secure security seeker seeking
seinfeld select selena seminole semperfi senator senators seng senior sensei sentinel septembe september
serega serena serenity sergeant sergei sergey sergi sergio sersolution server service sesame seven shado
shadow shadows shaggy shai shalom shaman shamrock shan shane shang shanghai shania shanna shannon shanti
shao shaolin shark sharks sharky sharon sharp shasta shawn shazam shearer sheba sheena shei sheila shelby
shell shelley shelly sheng shepherd sheridan sheriff sherman sherri sherry sherwood shibby shiloh shiner
shinobi shirley shock shocker shogun shopping short shorty shotgun shou showme showtime shuai shuang shui
shun shuo shutup sidney siemens sierra sigma silence silent silly silver silverad silvia simba simmons simon
simona simone simple simpson simpsons sims sinatra sinbad sinclair singer single sinister sinned sinner
sirius sissy sister sisters site sithlord sixers skate skater skeeter skidoo skiing skinny skipper skippy
skittles skorpion skydive skylar skyler skyline skywalke skywalker slacker slamdunk slappy slapshot slavik
slayer sleeper sleepy slider slim slinky slipknot slippery slowhand small smart smashing smeghead smegma
smelly smile smiles smiley smith smiths smitty smoke smoker smokes smokey smokie smokin smoking smooth
smudge snake snakes snapon snapper snapple snappy sneakers sneaky snickers sniper snooker snoop snoopdog
snoopy snow snowball snowboar snowboard snowflak snowman snuffy snuggles sobaka soccer socrates softail
softball software soldier soleil solitude solnce solo solomon solution some someone somethin something
sommer song sonic sonics sonny sonoma sony sooner sooners sophi sophia sophie soprano soulmate sound south
southern southpar southpark sowhat space spaceman spam spanish sparkle sparks sparky sparrow sparta spartak
spartan spartans spawn speaker spears special specialk spectre spectrum speed speedo speedy spencer sphinx
spice spider spiderma spiderman spidey spike spiker spikes spinner spirit spitfire splash splinter spock
sponge spongebo spongebob spooky sport sporting sports sporty spotty spread spring springer sprint sprite
spurs sputnik spyder squall squash squeeze squirrel srinivas ssss sssss ssssss sssssss ssssssss stacey stacy
stalker stallion standard stanford stanislav stanley staples star starbuck starcraf starcraft stardust
starfire starfish stargate starligh starman stars starship starstar start starter startrek starwars stasik
state static station stealth steam steel steele steeler steelers stefan stefano steffi stella stepan steph
stephani stephanie stephen stereo sterlin sterling steve steven stevens stevie stewart stick sticks sticky
stimpy sting stinger stingray stinky stocking stocks stolen stone stonecol stoned stoner stones stoney stop
store stories storm stormy straight strange stranger stratus strawberry street strength stress stretch
strider strike striker strip stroke strong stuart stubby stud student studio stuff stumpy stunner stupid
stylus suan subaru sublime submit subway subzero success sugar sullivan sultan summer summit sundance sunday
sundevil sunfire sunflowe sunflower sunny sunnyday sunrise sunset sunshin sunshine super superb superfly
superma superman supersta superstar support supreme surf surfer surfing survivor susan susana susanne sushi
sutton suzanne suzuki sveta svetik svetlana svoboda swallow sweden sweet sweetie sweetnes sweetness sweetpea
sweets sweety swimmer swimming switch sword swordfis swordfish swords sydney sylvia syncmaster syracuse
system syzygy tabitha tacobell tacoma talisman talon tamara tammy tang tango tank tanker tanner tanya tara
tardis target tarheel tarheels tartar tarzan tasha tatarin tatiana tattoo tatyana taurus taxman taylor
tazman tazmania tdutybq tdutybz teacher team tech technics techno teddy teddybea teddybear teenage tekken
telefon telephon temp tempest templar temple teng tennis tequila teresa terminal terminator terrapin terror
terry test tester testing testtest texas thailand thanatos thanks thankyou theater theatre theboss thecat
thedog thedoors thedude theend thegame thegreat thekid theking thelma theman theodore theone there theresa
therock thesims thing thirteen thisisit thoma thomas thompson thor three throat thuglife thumbs thumper
thunder thunderb thursday tian tiao tiberius tiburon ticket tickle tiffany tiger tigers tigger tight tights
timber time timmy timothy tina ting tinker tinkerbell tinman tintin tiny tipper titan titanic titanium
titans titleist toaster tobias toby today todd toejam toffee together toilet toledo tolkien tomato tomcat
tommy tommyboy tomorrow tomtom tong tony tool toolman toon tootie tootsie topcat topdog topgun topher topper
tornado toronto torres toshiba toto tototo tottenha tottenham towers toyota tracey tracker tractor tracy
trader traffic train trainer training trains trance transam trapper travel traveler travis treasure trebor
tree trevor trfnthbyf trial triangle tricia tricky trident trigger trinidad trinity triple tripod tripper
trisha tristan triton triumph trixie trojan trojans trombone trooper tropical trouble trout troy truck
trucker trucks truelove truman trumpet trunks trust tsunami tttttt tttttttt tuan tucker tuesday tulips
tunafish tundra tuning turbo turkey turner turtle tweety twenty twilight twinkle twins twisted twister tyler
typhoon tyrone tyson ufkbyf ultima ultimate ultra umbrella umpire undead underdog underground undertak
undertaker unicorn unique united universal universe unknown unreal upyours uranus ursula usarmy user usmc
usnavy utopia vacation vader vadim valencia valentin valentina valera valeri valeria valerie valhalla
valkyrie valley vampire vampires vanessa vanguard vanhalen vanilla varvara vasilisa vector vectra vedder
vegas vegeta velvet venera venice ventura venus vera verbatim veritas verizon vermont vernon verona veronica
veronika vertigo vette vfczyz vfhbyf vfhecz vfhufhbnf vfibyf vfksirf vfrcbv vfrcbvrf vfvekz vfvfgfgf vfvjxrf
viagra victor victoria victory video vietnam viewsonic viking vikings viktor viktoria viktoriya village
vincent vinnie vintage violet violetta violin viper vipers virgil virtual visa vision visual vitalik vivian
vjcrdf vkontakte vladik vladimir vladislav volcom volkswag volley volume volvo voodoo vortex voyager vsegda
vulcan vvvvvv waffle wagner walker wallace walleye wally walmart walnut walrus walter wanderer wang wanted
wapbbs warcraft wareagle warhammer warlock warlord warner warning warren warrior warriors warthog wasabi
washington wasser wassup wasted watch watcher water waterloo waters watson wayne weasel weather weaver
webber webhompas webmaste webmaster webster wedding weed weezer weird welcom welcome welder wendy weng
werder werewolf werner wesley west western westham westside westwood what whatever whatsup wheels whiskers
whiskey whisky whisper white whiteout whitesox whitey whitney whocares whynot wibble wicked wifey wilbur
wild wildcard wildcat wildcats wildfire wildman will willia william williams willie willis willow willy
wilson windmill window windows windsor windsurf wingman wings winner winners winnie winston winter wireless
wisdom wishbone wizard wolf wolfgang wolfie wolfman wolfpack wolverin wolverine wolves woman wombat women
wonder wood woodland woody woofer woofwoof woohoo wookie word work working world wowwow wraith wrangler
wrench wrestle wrestlin wrestling wright writer wutang wwww wwwwww wwwwwww xanadu xander xavier xerxes
xfiles xiang xiao xing xiong xtreme xuan yamaha yang yankee yankees ybrbnf ybrjkfq yeahbaby yellow yesyes
yfcntymrf yfnfif yfnfkmz ying yjdsqgfhjkm yoda yogibear yolanda yomama yong yosemite young yourmom yoyo
yoyoyo ytrewq yuan yugioh yummy yumyum yvette yvonne yyyyyy yzerman zachary zander zang zanzibar zaphod
zappa zaqwsx zaqxsw zaqxswcde zaraza zazaza zebra zeng zenith zephyr zeppelin zero zerocool zeus zhai zhang
zhao zhei zheng zhjckfd zhong zhou zhuai zhuang zhui zhun zhuo zidane ziggy zigzag zipper zippy zodiac
zombie zong zorro zuan zvezda zxcasd zxcasdqwe zxcv zxcvb zxcvbn zxcvbnm zxczxc zxzxzx zzzz zzzzz zzzzzz
zzzzzzz zzzzzzzz
`
    .trim()
    .split(/\s+/),
)
