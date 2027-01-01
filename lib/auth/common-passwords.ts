import 'server-only'
import { checkPasswordShape, type PasswordFault } from '@/lib/auth/password'

const LOOKALIKES: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '!': 'i',
}

/** True for a listed password, and for a listed word with digits, signs or repeats around it. */
function isCommon(password: string): boolean {
  const core = password.replace(/^\P{L}+|\P{L}+$/gu, '')
  const plain = core.replace(/[013457@$!]/g, (sign) => LOOKALIKES[sign] ?? sign)
  // `dragonnnnnn`, but also words that end in a double letter.
  const shortened = [core.replace(/(.)\1+$/u, '$1'), core.replace(/(.)\1+$/u, '$1$1')]
  // `password-password.1` is one word; two different words are a fair start of a passphrase.
  const words = new Set(password.split(/\P{L}+/u).filter(Boolean))
  return [password, core, plain, ...shortened, ...(words.size === 1 ? words : [])].some((text) =>
    COMMON.has(text),
  )
}

/** The reason to refuse a new password, or null. The server decides with this one (FR-009). */
export function checkPassword(password: string, email: string): PasswordFault | null {
  return checkPasswordShape(password, email) ?? (isCommon(password.toLowerCase()) ? 'common' : null)
}

// Made from xato-net-10-million-passwords-1000000.txt of SecLists
// (https://github.com/danielmiessler/SecLists, read on 2027-01-01), passwords of old leaks,
// the most used first. Taken here: entries of letters only; obscene ones are left out, this repository is public.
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

/** The 5000 most used words of 4 to 11 letters: refused with digits, signs or repeats around them. */
const WORDS = `
aaaa aaaaa aaaaaa aaaaaaa aaaaaaaa aaliyah aardvark aaron abbott abby abcd abcde abcdef abcdefg abcdefgh
aberdeen abgrtyu abigail abnormal abraham abrakadabra absolut absolute abstr access accord account achilles
action active adam adams adgjmptw adidas admin admiral adonis adrian adriana adrienne adult adults aezakmi
africa again aggies aikido airborne airbus airforce airplane airport airwolf akira alabama aladin alan
alaska albany albatros albert alberto albina albion alejandr alejandro aleksandr aleksandra aleksey alenka
alessandro alex alexalex alexande alexander alexandr alexandra alexia alexis alfa alfred alfredo alibaba
alice alicia alien aliens alina alisha alison alissa allan allen alliance allison allmine allsop allstar
almond aloha alone alpha alphabet alpine altima alucard always alyssa amadeus amanda amateur amateurs
amazing amazon amber amelia america american amerika amigo amsterda amsterdam anaconda anakin anarchy
anastasia anders andersen anderson andre andrea andreas andrei andres andrew andrey andromed andromeda andy
anfield angel angela angelica angelina angelo angels angie angus anhyeuem animal animals anime anita anna
annabell anne annette annie annika answer anthony anthrax antoine anton antoni antonio anubis anything
apache apollo apple applepie apples april aptiva aquarius aragorn arcadia archer archie argentina ariana
arizona arjay arlene armagedon armani army arnold arrow arrows artem artemis artemka arthur artist artur
arturo asasas asdasd asdasdasd asddsa asdf asdfasdf asdfg asdfgh asdfghj asdfghjk asdfghjkl asdfjkl asdfzxcv
asdzxc ashlee ashleigh ashley ashton asia asian aspire aspirine asterix astrid astro astros athena athens
athlon atlanta atlantic atlantis atomic attack attila attitude aubrey auburn audrey august augusta augustus
aurora aussie austin australi australia autumn avalanch avalon avatar avenger aviation awesome azamat azerty
azsxdc azsxdcfv baba babe babes babies baby babybaby babyblue babyboy babydoll babyface babygirl babylon
babylove bacardi bacchus back backdoor backup bacon badboy baddog badger badgirl badman baggins baggio
bagira bailey baker balance baldwin ball baller ballin balloon balloons balls bambam bamboo banana bananas
banane bandit bang bangbang banger bangkok bank banker banner banshee banzai barbados barbara barber barbie
barcelon barcelona barefoot barker barkley barnes barney baron barrett barron barry barsik bart bartman
barton basebal baseball basket basketba basketball basset batman battery battle baxter bayern bbbb bbbbb
bbbbbb bbbbbbbb bcfields bdsm beach beaches beacon beagle beamer bean beaner beanie beans bear bearbear
bearcat bearcats beardog bears beast beastie beatle beatles beatrice beautifu beautiful beauty beavis
because becker beckham becky beefcake beemer beer beerbeer beerman beetle believe belinda bell bella belle
bender benfica beng bengals benjamin bennett benny benson bentley beowulf beretta berger bergkamp berlin
bermuda bernard bernie bert bertha bertie bessie beta beth bethany better betty beverly bhbirf bian bianca
biao bicycle bigballs bigbear bigben bigbig bigbird bigblock bigblue bigboss bigboy bigcat bigdaddy bigdog
bigfish bigfoot bigger biggie biggles bigguy bigmac bigman bigmike bigmoney bigone bigred bigtime bigtit
bike bikini bilbo bill billie billy billybob billyboy bimmer bing bingo binladen biology bird birdie birdman
birthday biscuit bishop biteme bitter bizkit blabla blablabla black blackbir blackcat blackdog blackhaw
blackie blackjac blackjack blackman blackout blacks blacky blade blades blahblah blake blam blast blaster
blaze blazer blessed blessing blizzard blond blonde blondes blondie blood bloody blossom blow blue bluebird
blueblue blueboy bluedog blueeyes bluefish bluemoon blues bluesky boat bobafett bobbie bobbob bobby bobcat
bobdylan bobo bobobo boeing bogart bogdan bogey bohica bollox bolton bombay bomber bombers bonbon bond bone
bonehead bones bonita bonjour bonjovi bonkers bonnie bonsai booger boogie booker bookworm boom boomboom
boomer bootie boots boozer borabora boricua boris borussia bosco boss bossman boston bottle bottom bounce
bounty bowler bowling bowser bowwow boxer boxers boxing boxster boys brad bradford bradley brains brandi
brando brandon brandy brasil braves bravo brazil breast breasts breeze brenda brendan brent brett brewer
brewster brian briana brianna bridge bridget bright brighton brigitte bristol british britney brittany
brittney broadway brodie broken broker bronco broncos bronze brooke brooklyn brooks brother brothers brown
brownie browning browns bruce brucelee bruins bruno brutus bryan bryant bubba bubbas bubble bubbles buck
bucket buckeye buckeyes buckshot budapest buddah buddha buddie buddy buddyboy budlight budman budweise
buffalo buffett buffy bugger builder bull bulldog bulldogs bullet bullfrog bulls bullseye bummer bumper
bunker bunnies bunny burger burrito burton bush bushido business busted buster butch butcher butler buzz
buzzard byteme cabbage cactus cadillac caesar caitlin calico caliente californ california caligula callaway
callie callum calvin camaro cambiami camel camelot camels camera cameron camila camilla camille campbell
camper canada canadian cancel cancer cancun candace candice candle candy candyman cang cannabis cannon canon
cantona canyon capital capone caprice capslock captain caramel caravan carbon card cardinal cards carina
carl carla carlito carlitos carlo carlos carlton carmel carmen carnage carol carole carolin carolina
caroline carolyn carpedie carpet carrera carrie carrot carson carter cartman cartoon casanova cascade
caserta casey cash casino casper cassidy cassie castle castro catalina catcat catdog catfish catherin
catherine cathy catman cats cattle caught cavalier caveman ccbill cccc ccccc cccccc cccccccc cdtnbr cdtnkfyf
cecilia cedric celeb celeron celeste celica celine celtic celtics ceng center central century cerberus
cessna cfitymrf cgfhnfr chacha chad chai chainsaw chair chambers champ champion champs chan chance chandler
chanel chang change changed changeme channel chantal chao chaos charger chargers charity charlene charles
charley charli charlie charlott charlotte charlton charly charmed charter chase chaser cheater check
checkers cheech cheeks cheers cheese cheetah chef chelsea chemical cheng cherokee cherry cheryl chester
chevelle chevrole chevrolet chevy chewie cheyenne chicago chichi chicken chickens chicks chico chief chiefs
children chillin chilly chimera china chinook chip chipmunk chipper chippy chivas chloe chocolat chocolate
choice chong choochoo chopin chopper chou chris chrisbln chrissy christ christia christian christie christin
christina christine christma christmas christop christopher christy chrome chronic chrono chrysler chuai
chuang chubby chuck chuckie chuckles chucky chui chun chunky chuo church ciccio cicero cigar cigars cinder
cindy cinema cinnamon circle circus citadel citizen city civic cjkysirj cjkywt claire clancy clapton
clarence clarinet clark classic classics claude claudi claudia claudio claymore clayton clemson cleo
clevelan clifford climber clinton clipper cloud clouds clover clown clowns club coach cobain cobalt cobra
cobras cocacola cocaine coco coconut codered cody coffee cohiba coke coldbeer coleman colleen college collin
collins colnago colombia colonel colorado colors colton coltrane columbia columbus comanche combat comet
comics command commando common company compaq compute computer concord concorde concrete condom condor
confused cong connect conner connie connor conover conrad consumer contact content control cookie cookies
cool coolcool cooldude cooler coolguy coolio coolman coolness cooper copper corey corleone cornell corolla
corona corrado corsair corvette cosmic cosmo cosmos cosworth cottage cotton coucou cougar cougars counter
country county courage courtney cowboy cowboys coyote crack cracker craig cramps crash crawford crazy
crazybab cream creamy creation creative creature credit cricket criminal crimson cristian cristina critter
crjhgbjy cross crow cruise cruiser crunch crusader crusher crysis crystal cthtuf cthulhu cthutq ctrhtn cuan
cubbies cubswin cuddles cupcake curious curtis custom cutter cxfcnmt cyber cyclone cyclops cygnus cynthia
cypress dabears dada dadada daddy daemon daewoo dagger daisy dakota dale dalejr dallas dalshe dalton damage
damian damien dammit dana dance dancer dancing dandan dang danger danie daniel daniela danielle daniil
danila danni danny dannyboy dante danzig daphne darius dark darklord darkman darkness darkside darkstar
darlene darling darrell darren darryl darwin dave david davide davids davidson davis dawg dawn dawson dayton
daytona dbrnjh dbrnjhbz dddd ddddd dddddd ddddddd dddddddd deacon dead deadhead deadman deadpool dean deanna
death debbie deborah december deedee deejay deep deeper deer defender defense defiant deftones delete
delight delilah dell delphi delta deluxe demo demon demons denali deng denis denise deniska dennis denver
depeche derek derrick desert design designer desire desiree deskjet desmond destin destiny destroy detroit
deutsch devil devildog devils dexter dfcbkbq dfkthbz dfkthf dfktynbyf dfvgbh dharma diablo dialog diamond
diamonds dian diana diane dianne diao diego diehard diesel dietcoke dieter digger diggler digimon digital
dilbert dilligaf dillon dima dinamo ding dingdong dino dinosaur direct director dirtbike dirty discover
disney diver divine divorce dixie dkflbckfd dkflbvbh doberman doctor dodge dodger dodgeram dodgers dododo
dogbert dogboy dogcat dogdog dogfood dogg dogger doggie doggy doghouse dogman dogs doitnow dollar dollars
dolly dolores dolphin dolphins domain dominic domino donald dong donkey donna donnie donovan donuts doobie
doodle doodoo doofus doogie dookie doomsday door dorian dorothy dotcom dottie double doudou doug doughboy
douglas down download downtown dracula drago dragon dragonba dragonball dragons dragoon drake drakon dream
dreamer dreams drew drive driver drizzt droopy drowssap drpepper drummer dthjybrf duan dublin ducati duchess
duck duckie dude dudedude dudley duke duncan dundee dupont durango duster dustin dusty dutch dutchess dwayne
dwight dylan dynamite dynamo dynasty eagle eagles earnhard earth eastside eastwood easy ebony eclipse eddie
edgar edison eduard eduardo edward edwards eeeee eeeeee eeyore eileen einstein ekaterina elaine eldorado
eleanor electra electric electro electron element elena elephant eleven elijah elite elizabet elizabeth
elizaveta ellie elliot elliott elvira elvis elwood emerald emerson emilia emily eminem emma emmanuel emmitt
empire energy engage engine engineer england english enigma enjoy enrico enter enterme enterpri enterprise
entropy epsilon eraser eric erica ericsson erik erika erin ernest ernie escape esther estrella eternal
eternity eugene eureka europa europe evan evelyn everest everett everton evolution excalibu excalibur exodus
exotic explorer express extreme fabian fabric face faith faithful falcon falcons fallen fallout family
famous fandango fang fantasia fantasy farley farmer farscape farside fashion fast fastball faster fatboy
fatcat father fatima fatman fatty feather february federal federico feet felicia felipe felix female fender
feng fergie fergus ferguson fernand fernando ferrari ferret ferris fester festival ffff fffff ffffff
ffffffff fghtkm fgtkmcby ficken fiction fidelio fiesta figaro fight fighter filter filthy finance finger
fingers finish fire fireball firebird firefire firefly firefox fireman firewall first fish fisher fishes
fishhead fishin fishing fishman fitness five fktrcfylh fktrcfylhf fktrctq flames flamingo flanker flash
flatron fletch fletcher flexible flight flipper floppy florence florian florida flounder flower flowers
floyd fluffy flyboy flyers flyfish flying focus foobar food foot footbal football force ford forest forever
forfun forget forgot format formula forrest forsaken fortuna fortune forum forward foryou fossil foster
fountain fowler foxtrot france frances francesc francesco francis franco francois frank frankie franklin
franky fraser freak freaks freaky freckles fred freddie freddy frederic fredfred free freebird freedom
freefree freeman freeuser freeway freeze french fresh friday friend friendly friends fright frisco frisky
fritz frodo frog frogger froggy frontier frost frosty frozen fubar fugazi fulham fullmoon function funfun
funny funtime fusion futbol future fuzzy fyfcnfcbz fylhtq fytxrf fyutkbyf gabrie gabriel gabriela gabriell
gadget gagging galaxy galina galore gambit game gameboy gamecube gameover games gandalf ganesh gang gangsta
gangster garage garbage garcia garden garfield gargoyle garion garrett gary gasman gaston gateway gator
gatorade gators gawker gbhfvblf gbpltw gegcbr geheim gemini gene general genesis geneva geng genius geoffrey
georg george georgia gerald gerard german germany geronimo gertrude gesperrt getmoney getout getsome gfhjkm
gggg ggggg gggggg gggggggg ghbdtn ghbdtnbr ghblehjr ghetto ghjcnj ghjcnjnfr ghost ghostrider ghosts giant
giants gibson gidget gilbert gilles gillian ginger giorgi giorgio giovanni giraffe girl girls giuseppe gizmo
gizmodo gjkbyf glacier gladiator glenn global gloria glory gmoney goalie goat goaway gobears goblin goblue
gobucks goddess godfathe godfather godsmack godzilla gofish goforit gogo gogogo goirish goku gold goldberg
golden goldfish goldie goldstar goldwing golf golfball golfer golfgolf golfing goliath gollum gonavy gong
gonzalez gonzo goober good goodboy goodbye goodluck goodman goodtime goofy google gooner goose gopher gordon
gore gorgeous gorilla gotcha goten gothic gotohell govols grace gracie graham grande grandma granny grant
graphics grateful grease great greatone greece green greenbay greenday greene greens greg gregor gregory
gremlin grendel gretchen gretzky griffey griffin gringo grizzly gromit groove groovy groucho groups grover
grumpy guai guang guardian guest guiness guinness guitar guitars gundam gunnar gunner gunners gunther gustav
guyver habibi hack hacked hacker haggis haha hahaha hahahaha hailey hairy halflife halifax hallie hallo
hambone hamburg hamilton hamish hamlet hammer hammers hammond hampton hamster handsome handyman hang hank
hanna hannah hannibal hans hansen hansolo happiness happy happyday hard harder hardon hardrock hardware
harley harmony harold harper harris harrison harry harrypotter harvard harvest harvey hassan hastings havana
havefun hawaii hawaiian hawk hawkeye hawkeyes hayabusa hayden hayley head health heart hearts heat heater
heather heaven heckfy hector hedgehog hehehe heidi heineken helen helena helene hell hellboy hellfire hello
helloo hellos hellyeah helmet help helpme hendrix heng henry herbert herbie hercules here heritage herman
hermes hershey hesoyam hewlett heyhey heynow hhhh hhhhhh hhhhhhhh hidden higgins high highheel highland
highway hihihi hill hillary hilton hiphop hippie history hithere hitman hjccbz hjvfirf hobbes hobbit hockey
hohoho hokies holden hole holiday holidays holland hollow holly hollywoo hollywood holmes home homeboy homer
homerj homers homerun honda hondas honey hong hongkong hookem hookup hooligan hooper hoosier hoosiers hooter
hooters hootie hoover hope hopeful hopeless hopper horizon horndog hornet hornets horney horse horses hotbox
hotboy hotdog hothot hotred hotrod hotshot hotstuff hottie house houses houston hover howard howdy huai
huang hubert hudson hughes hummer hungry hunt hunter hunting hurley hurrican husker huskers huskies hyperion
iamgod ibanez iceberg icecream icehouse iceman idiot idontkno idontknow idunno iforgot igor iguana ihateyou
iiii iiiiii illini illinois illusion iloveme iloveu iloveyo iloveyou imagine imation immortal impact impala
imperial incubus india indian indiana indians indigo infantry inferno infiniti infinity ingrid insane
insanity insert inside insomnia inspiron integra intel internet intrepid intruder inuyasha iomega ipswich
ireland irina irish irishman ironman isaac isabel isabella isabelle isaiah iscool island islander israel
istanbul italia italian itsme ivan ivanov ivanova iverson iwantu jabroni jack jackal jackie jackpot jackson
jacob jacobs jacques jade jagger jaguar jake jakejake jamaica james jamesbon jamesbond jameson jamie jammer
jammin jane janet janice janine january japan japanese jared jarhead jarvis jasmin jasmine jason jasper java
javier jaybird jayden jayhawk jayhawks jayjay jayson jazz jazzman jean jeanette jeanne jedi jeep jeff
jeffery jeffrey jelly jellybea jenkins jenn jenna jennie jennife jennifer jenny jensen jeremiah jeremy
jericho jerome jerry jersey jess jesse jessic jessica jessie jester jesus jethro jets jetski jewels jezebel
jiang jiao jiggaman jill jillian jimbo jimbob jimjim jimmie jimmy jing jingle jiong jjjj jjjjj jjjjjj
jjjjjjjj jktymrf joanna joanne jockey joejoe joey johann johanna johannes john johnboy johnjohn johnny
johnson jojo jojojo joker jokers jonathan jones jonjon jorda jordan jose joseph josh joshua journey joyjoy
jrcfyf juan juanita jubilee judith judy juggalo juice juicy julia julian julie julien juliet juliette julius
july jump jumper june junebug jungle junior jupiter justdoit justice justin justine justme juventus kahuna
kaiser kaitlyn kakashka kaktus kamikaze kamila kang kangaroo kansas karate karen karin karina karma karolina
kashmir kasper katana katarina kate katerina katherin katherine kathleen kathryn kathy katie katrin katrina
kawasaki kayla kaylee keegan keenan keeper keith keller kelley kellie kelly kelsey kendall kendra keng
kennedy kenneth kenny kenshin kentucky kenwood kenworth kermit kevin keyboard keystone keywest kfhbcf kicker
kidrock kids kiki kilroy kimber kimberly kinder king kingdom kingfish kingkong kingpin kingston kipper kirby
kirill kirsten kirsty kiss kisses kissing kisskiss kissme kitchen kitkat kitten kittens kitty kittycat
kittykat kjkszpj kjrjvjnbd klaster kleopatra klingon knickers knicks knight knights knockers knopka kodiak
kokoko kolobok komodo kong kool korn koroleva koshka kosmos kostya kotaku kotenok kramer krasotka kris
krishna krista kristen kristi kristin kristina kristine kristy krusty krypton krystal ktyjxrf kuai kuang
kume kungfu kyle labrador labtec lacrosse ladies lady ladybug laguna lakers lakota lala lalala lalalala
lambert lamer lamont lance lancelot lancer landon lang lansing laptop larisa larry laser lassie lasvegas
latin latina latinas latino laura laurel lauren laurence laurent laurie lawrence lawyer lazarus leader
leanne leather ledzep leelee legacy legend legion legolas lemon lemonade lemons lena leng lennon leon
leonard leonardo leonid leopard lesley leslie lespaul lestat lester letmein letsgo letter lewis lexmark
lexus liang liao liberty library life lifehack lifetime light lighter lightnin lightning lights lilian
lillian lilly lincoln linda lindros lindsay lindsey ling lion lionel lionking lions lips lipstick liquid
lisa lisalisa lithium little live liverpoo liverpool living lizard lizzie lkjhgf lkjhgfdsa llll llllll
llllllll loaded lobster loco logan logitech lokomotiv lola lolipop lollipop lollol lollypop lolo lololo
london lonely lonestar lonewolf long longbow longhorn longjohn look looker looking looney looser lord
lorenzo lori lorraine loser losers lost lottie lotus loud louie louis louise loulou love lovebug loveit
loveless lovelove lovely loveme lover loverboy lovers loveyou loving lowrider ltybcrf luan lucas lucifer
lucille lucky luckydog lucy ludmila ludwig luis luke lulu lumber lust luther lvbnhbq lynn macdaddy machine
mack macross madcat madden maddie maddog madeline madina madison madman madmax madness madonna madrid
maestro magazine magelan maggi maggie maggot magic magical magician magick magicman magnet magnolia magnum
magnus magpie maiden mail mailman majestic major makaveli maksim maksimka malaka malcolm malibu malina
mallard mallory malone mama mamama mamamama mamapapa manager manchest manchester mancity mandarin mandingo
mandy mang mango maniac manila mankind manman manning manolo manowar manson mantis manuel manuela manutd
maradona marathon marc marcel marcello march marcia marco marcos marcus margaret margarita mari maria mariah
marian mariana marianna marianne marie marika marilyn marin marina marine mariners marines marino mario
marion mariposa marisa marissa marius mark marker market markus marlboro marlene marley marlin marlon
married mars marsha marshall martha martin martina martine martinez martini marty marvel marvin mary maryann
maryjane maryland masamune mason massage massimo massive maste master masters matador mathew matilda matrix
matt matteo matthew matthews mattie mature maureen maurice maverick maxell maxim maxima maxime maximum
maximus maxine maxmax maxwell maxx mayday mayhem maynard mazafaka mazda mckenzie mclaren meagan meat
meatball meathead meatloaf mechanic media medic medical medicine medusa megadeth megaman megan megatron
meghan meister melanie melinda melissa mellon mellow melody melvin member meme mememe memorex memory memphis
menace meng meowmeow mephisto mercedes mercury meredith meridian merlin merlot mermaid mersedes metal
metallic metallica method mets mexican mexico miami mian miao michae michael michaela micheal michel michele
michell michelle michigan mickey micro microlab micron microphone microsof microsoft midget midnight midway
mighty miguel mihail mike mikemike mikey milan milana milano milena miles military milkman miller millie
million millions millwall milo milton mimi mine minecraft ming minime minnie miracle mirage miranda miriam
mirror misery misfit misfits misha mishka mission missouri missy mister mistress misty mitch mitchell
mittens mmmm mmmmm mmmmmm mmmmmmmm mnbvcx mnbvcxz mobile model models modena mohamed mohammed mojo mollie
molly mollydog moloko molson mommy momo momomo momoney monaco monalisa monarch monday mondeo money moneyman
moneys mongoose monica monika monique monitor monke monkey monkeybo monkeys monopoly monroe monster monsters
montana monte montreal monty moocow mookie moomoo moon moonbeam moondog moonlight moose mordor more moreno
morgan moritz morning morpheus morris morrison mortal mortgage mortimer moscow moses moskva mother
motherlode motley motorola mountain mouse mouth movie movies mozart mudvayne mulder mullet multiplelo
munchkin muppet murder murphy murray musashi muscle muscles mushroom music musica musicman mustafa mustang
mustangs mustard mybaby mygirl mykids mylife mylove myname mypassword myself mystery mystic nadine namaste
nancy nang nanook napoleon napoli napster naruto nascar nasty nastya natali natalia natalie natasha nathalie
nathan nation national natural nature nebraska nellie nelson nemesis neng neptune netscape network nevada
nevermind newbie newcastl newlife newman newport news newton newyork nextel nfnmzyf nfytxrf nguyen niang
niao nice niceguy nicholas nichole nick nickel nicol nicola nicolas nicole night nightmare nights nike
nikita nikitos nikki nikola nikolay nimbus nimrod nina niners ning ninja ninjas nintendo nipper nirvana
nissan nitram nnnnnn nobody noelle nofear nokia nolimit nomore none nong nonono noodle noodles nookie normal
norman north northern norton norway norwich nothing nova novell november ntktajy nuan nugget nuggets number
nurses nutmeg nuts nutter nuttertools nygiants nyjets nylons nymets oakland oakley oasis oatmeal obelix
obiwan oblivion ocean oceans october odessa office officer ohyeah oilers oklahoma okokok oksana oldman oleg
olga oliver olivia olivier omega onelove onetime onetwo online onlyme oooo oooooo open openup operator
optimus oracle orange oranges orchid oregon orient original orioles orion orlando oscar osiris othello otto
outkast outlaw over overlord oxford ozzy pablo pacers pacific packard packer packers pacman paddle padres
paint paintbal paintball painter pakistan palace paladin pallmall palmer paloma pamela panama panasoni
panasonic pancho panda pandora pang pantera panther panthers pants pantyhos panzer papa paper paradise
paradox paranoid paris park parker parola parrot partner party pascal passat passion passme passport passwd
passwor password passwords passwort pasword patches patience patric patrice patricia patrick patriot
patriots patton patty paul paula paulie paulina pauline pavel pavilion pavlov payton pdtplf peace peach
peaches peanut peanuts pearl pearljam pebbles pedro peekaboo peepee peewee pegasus pelican pencil penelope
peng penguin penguins penny pentium people pepe pepito pepper pepsi perfect persik person personal pete
peter peterpan peters peterson petra petrov peugeot peyton phantom pharmacy pheonix phil philip philippe
philips phillies phillip phillips philly phish phoebe phoenix phone photo photos phpbb pian piano pianoman
piao piazza picard picasso piccolo pickle pickles pickup pics picture pierce pierre piglet pikachu pillow
pilot pinball pineappl pineapple ping pingpong pinhead pink pinkfloy pinkfloyd pinky pioneer pipeline piper
pippen pippin pippo piramida pirate pirates pisces pistol pistons pitbull pixies pizza pizzas placebo planet
plasma plastic platinum platypus play player players playing playstat playstation playtime please pleasure
plumber pluto plymouth pobeda pocket poetry poipoi poison poiuy poiuyt poiuytrewq pokemon poker poland
polaris police polina polly polo polopolo polska pompey poncho pontiac pony poochie poodle pooh poohbear
pookie pool poop pooper poopie poopoo pooppoop poopy pooter popcorn popeye popo popopo popper poppop poppy
porkchop porsche porter portland portugal poseidon positive possum postal postman potato pothead potter
powder powell power powers pppp ppppp pppppp pppppppp praise prayer preacher precious predator prelude
premier premium presario presiden presto preston pretty primus prince princes princess pringles printer
prissy private privet prodigy profit project promise property prophet prowler proxy psycho public puddin
pudding puffin puffy pulsar pumpkin pumpkins punisher punk punkin punkrock puppet puppies puppy pupsik
purdue purple puss pussey pussie pussies putter pyramid python qawsed qawsedrf qazqaz qazwsx qazwsxed
qazwsxedc qazxsw qazxswedc qazzaq qiang qiao qing qiong qqqq qqqqq qqqqqq qqqqqqq qqqqqqqq quality quan
quantum quartz quattro queen queenie queens quest quincy qwaszx qweasd qweasdzxc qweqwe qweqweqwe qwer
qwerasdf qwerqwer qwert qwerty qwertyu qwertyui qwertyuio qwertyuiop qwertz qwqwqw rabbit rabota race
racecar racer racerx rachael rachel racing radical radio radiohea radiohead rafael ragnarok raider raiders
railroad rain rainbow rainman raistlin ralph rambler rambo ramirez rammstein ramona ramones ramrod ramses
ramsey rancid randall random randy rang ranger rangers raptor raquel rascal rasputin rasta rastaman raven
ravens raymond rayray razz rbhbkk rctybz reader reading ready reagan reality really realmadrid reaper
rebecca rebel rebels reckless record records recovery redalert redbird redbull reddevil reddog reddwarf
redfish redfox redhead redhot redline redman redneck redred redrose redrum reds redskins redsox redwing
redwings redwood reebok reefer reflex reggie regina register reload remember remote renata renault renee
renegade reng rereirf rescue research resident respect retired revenge review reynolds rfhbyf rfnthbyf
rfrfirf rfrnec rhbcnbyf rhfcjnrf rhiannon rhino rhjrjlbk rhonda rhtdtlrj ricardo rich richard richards
richie richmond rick ricky rider rightnow riley ripken ripley ripper ripple river rivers rjhjktdf rjirfrgbde
rjntyjr rjycnfynby roadking roadrunn roadster robbie robert roberta roberto roberts robin robinson robot
robotech robotics rochelle rock rocker rocket rockets rockford rockhard rockon rocks rockstar rocky rodman
rodney roger rogers roland roller rolling rolltide roman romance romano romans romashka romeo romero rommel
ronald ronaldo rong ronnie rookie rooney rooster rootbeer roscoe rose rosebud rosemary rosie rotten rover
rovers roxanne royal royals rrrrrr rtyuehe ruan rubber rubble ruby rudy rufus rugby rules rulez runescape
runner running rupert rush ruslan russell russia russian rustam rusty ryan sabbath sabina sabine sabres
sabrina sacred sadie safari safety sahara sailboat sailing sailor saint saints sairam saiyan sakura
salamander salasana saleen sally salmon salome salomon salvador samantha samara samiam sammie sammy sampson
samsam samson samsun samsung samtron samuel samurai sanchez sancho sander sanders sandiego sandman sandra
sandro sandwich sandy sanfran sang sanity santa santafe santana santiago santos sapper sapphire sara sarah
saratoga sasasa sascha sasha sassy sasuke satan satana saturday saturn sauron sausage sausages savage
savanna savannah sayang scania scanner scarface scarlet scarlett school science scooby scoobydo scoobydoo
scorpio scorpion scotch scotland scott scottie scotty scout scrabble scratch scream screen script scruffy
scuba scully seadoo seahawks seamus sean searay search season seattle sebastia sebastian second secret
secrets secure security seeker seeking seinfeld select selena seminole semperfi senator senators seng senior
sensei sentinel septembe september serega serena serenity sergeant sergei sergey sergi sergio sersolution
server service sesame seven shado shadow shadows shaggy shai shalom shaman shamrock shan shane shang
shanghai shania shanna shannon shanti shao shaolin shark sharks sharky sharon sharp shasta shaved shawn
shazam shearer sheba sheena shei sheila shelby shell shelley shelly sheng shepherd sheridan sheriff sherlock
sherman sherri sherry sherwood shiloh shiner shirley shock shocker shogun shooter shopping short shorty
shotgun shou showme showtime shuai shuang shui shun shuo shutup sidney siemens sierra sigma silence silent
silly silver silverad silvia simba simmons simon simona simone simple simpson simpsons sims sinatra sinbad
sinclair singer single sinister sinned sinner sirius sissy sister site sithlord sixers skate skater skeeter
skidoo skiing skinny skipper skippy skittles skorpion skydive skylar skyler skyline skywalke skywalker
slacker slamdunk slappy slapshot slavik slayer sleeper sleepy slider slim slinky slipknot slippery slowhand
small smart smashing smeghead smegma smelly smile smiles smiley smith smiths smitty smoke smoker smokes
smokey smokie smokin smoking smooth smudge snake snakes snapon snapper snapple snappy sneakers snickers
sniper snooker snoop snoopdog snoopy snow snowball snowboar snowboard snowflak snowman snuffy snuggles
sobaka soccer socrates softail softball software soldier soleil solitude solnce solo solomon solution some
someone somethin something sommer song sonic sonics sonny sonoma sony sooner sooners sophi sophia sophie
soprano soulmate sound southern southpar southpark sowhat space spaceman spanish sparkle sparks sparky
sparrow sparta spartak spartan spartans spawn speaker spears special specialk spectre spectrum speed speedo
speedy spencer sphinx spice spider spiderma spiderman spidey spike spiker spikes spinner spirit spitfire
splash splinter spock sponge spongebo spongebob spooky sport sporting sports sporty spread spring springer
sprint sprite spunky spurs sputnik spyder squall squash squeeze squirrel srinivas ssss sssss ssssss sssssss
ssssssss stacey stacy stalin stalker stallion standard stanford stanislav stanley staples star starbuck
starcraf starcraft stardust starfire starfish stargate starligh starman stars starship starstar start
starter startrek starwars stasik state static station stealth steam steel steele steeler steelers stefan
stefano steffi stella stepan steph stephani stephanie stephen stereo sterlin sterling steve steven stevens
stevie stewart stick sticks sticky stiffy stimpy sting stinger stingray stinky stocking stocks stolen stone
stonecol stonecold stoned stoner stones stoney stop store stories storm stormy strange stranger stratus
strawberry street strength stress stretch strider strike striker strip stroke stroker strong stuart stud
student studio studly stuff stumpy stunner stupid stylus suan subaru sublime submit subway subzero success
sugar suicide sullivan sultan summer summit sundance sunday sunfire sunflowe sunflower sunny sunnyday
sunrise sunset sunshin sunshine super superb superfly superma superman supersta superstar support supreme
surf surfer surfing susan susana susanne suzanne suzuki sveta svetik svetlana svoboda swallow sweden sweet
sweetie sweetnes sweetpea sweets sweety swimmer swimming switch sword swordfis swordfish swords sydney
sylvia syncmaster syracuse system syzygy tabitha tacobell tacoma talisman talon tamara tammy tang tango tank
tanker tanner tanya tara tardis target tarheel tarheels tartar tarzan tasha tatiana tattoo tatyana taurus
taxman taylor tazman tazmania tdutybq tdutybz teacher team tech technics techno teddy teddybea teddybear
teen teens tekken telefon telephon temp tempest templar temple teng tennis tequila teresa terminal
terminator terrapin terror terry test tester testing testtest texas thailand thanatos thanks thankyou
theater theatre theboss thecat thedog thedoors thedude theend thegame thegreat thekid theking thelma theman
theodore theone there theresa therock thesims thing thirteen thisisit thoma thomas thompson thor three
threesom throat thuglife thumbs thumper thunder thunderb thursday tian tiao tiberius tiburon ticket tickle
tiffany tiger tigers tigger tight tights timber time timmy timothy tina ting tinker tinkerbell tinman tintin
tiny tipper titan titanic titanium titans titleist titten toaster tobias toby today todd toejam toffee
together toledo tolkien tomato tomcat tommy tommyboy tomorrow tomtom tong tongue tony tool toolman toon
tootie tootsie topcat topdog topgun topher topper tornado toronto torres toshiba toto tototo tottenha
tottenham towers toyota tracey tracker tractor tracy trader traffic train trainer trains trance transam
trapper travel traveler travis treasure trebor tree trevor trfnthbyf trial triangle tricia tricky trident
trigger trinidad trinity triple tripod tripper trisha tristan triton triumph trixie trojan trojans trombone
trooper tropical trouble trout truck trucker trucks truelove truman trumpet trunks trust tsunami tttttt
tttttttt tuan tucker tuesday tulips tunafish tundra tuning turbo turkey turner turtle tweety twenty twilight
twinkle twins twisted twister tyler typhoon tyrone tyson ufkbyf ultima ultimate ultra umbrella umpire undead
underdog underground undertak undertaker unicorn unique united universal universe unknown unreal upyours
uranus ursula usarmy user usmc usnavy utopia vacation vader vadim valencia valentin valentina valera valeri
valeria valerie valhalla valkyrie valley vampire vampires vanessa vanguard vanhalen vanilla varvara vasilisa
vector vectra vedder vegas vegeta velvet venera venice ventura venus vera verbatim veritas verizon vermont
vernon verona veronica veronika vertigo vette vfczyz vfhbyf vfhecz vfhufhbnf vfibyf vfksirf vfrcbv vfrcbvrf
vfvekz vfvfgfgf vfvjxrf viagra victor victoria victory video vietnam viewsonic viking vikings viktor
viktoria viktoriya village vincent vinnie vintage violet violetta violin viper vipers virgin virginia
virtual visa vision visual vitalik vivian vjcrdf vkontakte vladik vladimir vladislav volcom volkswag volley
volume volvo voodoo vortex voyager vsegda vulcan vvvvvv wagner walker wallace walleye wally walmart walnut
walrus walter wanderer wang wanted wapbbs warcraft wareagle warhammer warlock warlord warner warning warren
warrior warriors warthog wasabi washington wasser wassup wasted watch watcher water waterloo waters watson
wayne weasel weather weaver webber webhompas webmaste webmaster webster wedding weed weezer weird welcom
welcome welder wendy weng werder werewolf werner wesley west western westham westside westwood what whatever
whatsup wheels whiskers whiskey whisky whisper white whiteout whitesox whitey whitney whocares whynot wibble
wicked wifey wilbur wild wildcard wildcat wildcats wildfire wildman will willia william williams willie
willis willow willy wilson windmill window windows windsor windsurf wingman wings winner winners winnie
winston winter wireless wisdom wishbone wizard wolf wolfgang wolfie wolfman wolfpack wolverin wolverine
wolves woman wombat women wonder wood woodland woody woofer woofwoof woohoo wookie word work working world
wowwow wraith wrangler wrench wrestle wrestlin wrestling wright writer wutang wwww wwwwww xanadu xander
xavier xerxes xfiles xiang xiao xing xiong xtreme xuan yamaha yang yankee yankees ybrbnf ybrjkfq yeahbaby
yellow yesyes yfcntymrf yfnfif yfnfkmz ying yjdsqgfhjkm yoda yogibear yolanda yomama yong yosemite young
yourmom yoyo yoyoyo ytrewq yuan yugioh yummy yumyum yvette yvonne yyyyyy yzerman zachary zalupa zander zang
zaphod zappa zaqwsx zaqxsw zaqxswcde zaraza zazaza zeng zenith zephyr zeppelin zero zerocool zeus zhai zhang
zhao zhei zheng zhjckfd zhong zhou zhuai zhuang zhui zhun zhuo zidane ziggy zigzag zipper zippy zodiac
zombie zong zorro zuan zvezda zxcasd zxcasdqwe zxcv zxcvb zxcvbn zxcvbnm zxczxc zxzxzx zzzz zzzzz zzzzzz
zzzzzzz zzzzzzzz
`

/** The 1500 most used of 12 letters and more that the other rules do not catch already. */
const LONG = `
aaaaavladaaaaa ababagalamaga abretesesamo accountblock adidasandnike administrati administration
administrato administrator administrators advisornation aeronautical aezakmiwanrltw affectionate
afterforever ageofempires ahernjdsqcfl ahfyrbyintqy ahfyrtyintqy ajaxkampioen akucintakamu aleaiactaest
aleksandrina aleksandrova aleksandrovich aleksandrovna alertemailms alertpaydoubl alexandrovich alexandrovna
alexthegreat alhamdulillah alinkamalinka allahisgreat alleniverson alliteration allyouneedislove
almostfamous aloneinthedark alteclansing alteredmotion alyssamilano amadeusptfcor americanidol americanista
amochocolate amorimfelipe andreicusnir andrewjackie andrewrudakqwq angelofdeath anhchiyeuminhem
anhyeuemnhieulam animalplanet annihilation antaeuszitti antananarivu antoniobanderas antonionunes
antoshenechka anytimetoday apocaliptica apocalyptica apostalofdeath appropriated architecture arminvanbuuren
arquitectura arrozconleche ashleysparks astronomical atlantabraves atsonlinejobs atyourbusiness auburntigers
augustburnsred austinpowers avadakedavra avengedsevenfold avrillavigne awdqseawdssa badboyforlife
bagautdinova balloonssnoollab bandofbrothers barneyrubble barrysanders bayernmunche bbcecujcgjlm
bcgjldsgjldthnf bcnjhbzhjccbb bcnjhbzlbpfqyf bdfybdfyjdbx bellatlantic bertandernie beverlyhills
bfreesupping bianconerone biedroneczka biggiesmalls bigpopparyan bilbobaggins biochemistry birthdaygirl
blackandwhite blackdiamond blackestnight blackholesun blackpanther blacksabbath blacksonblon blessthefall
blondiesrule bltynbabrfwbz bmstulobanov bnimdasflgbnq bobthebuilder boogienights boomersooner bordercollie
borntobewild bostonbruins bostonredsox bountyhunter bpgjldsgjldthnf bradleycooper braunschweig bravocharlie
breakthrough bringmetolife britneyspear britneyspears browniesunda buffysummers burninglight businessbabe
butlerandsly byajhvfwbjyysq bylecnhbfkbpfwbz bylekmutywbz bynthathtywbz bynthyfwbjyfk calcavecchia
campbellsport cannotremember cartoonnetwork cbhtytdtymrbq cbkmvfhbkkbjy cbvcbvjnrhjqcz cbvtycbyjrbz
cbybqgjgeufq cbyuekzhyjcnm cegthxtgeibkj cerfytktpmdfrr cexrfrhfityfz cfirfrfrfirf cfvfpyftimrfrjq
cfvfzcxfcnkbdfz cfvfzrhfcbdfz cfvjythajhtdf cgfcbujcgflb cgfcbujcgjlb cgfhnfrvjcrdf cgfhnfrxtvgbjy
cghfdtlkbdjcnm cgjldsgjldthnjv championship chaoscontrol charliebrown checkinglevel cheekymonkey
cheeseburger chelseaforever chesterfield chfymujcgjlyz chicagobears chicagobulls chiyeuminhem cinemabizarre
cinqfontaines cityofangels civilization civilservice civilservices cjdthitycndj cjdthityyjctrhtnyj
cjkytxysqpfqxbr cjkywtcdtnbn cliegaliases clkursitesux closethedoor cnfhsqgfhjkm cnfybckfdjdbx cnfybckfdjdyf
cnhjbntkmcndj cnhtkmybrjdf cnjghjwtynjd cnjvfnjkjubz comeandgetit comeflywithme cometogether commonwealth
communication compatibility confidencial confidential configuratio confirmation constellation constitution
construction contemporary contortionist contraspemspero conversation cookiemonste cookiemonster coolermaster
corperfmonsy cosmopolitan counterstrike covertbeflap cradleoffilth crashoverride cristianoronald
cristianoronaldo crosscountry ctdthjldbycr ctdthjljytwr cthdthbvfyuj cthtytdtymrbq cthutqsergey ctvtyctvtysx
czcmrbvfczcmrb daemonshadow daggermaster daleearnhardt dallascowboy damonsalvatore danilamaster
darinkabibalova darkmagician dashakakasha dataperfcoun davegrantbrown davidarenson davidbeckham davidgaleana
daytonabeach dbhnefkmyjcnm dbnzufdhbkjd dbzearthlink dbzmicrosoft dbzursitesux dctgjkexbncz ddtlbntgfhjk
deadcandance deadmanwalking degenerationx delanoteslik delbocavista denverbroncos desbravadore desertscorpio
detroitlions deusdoimpossivel dfktynbyjdbx dflbvybrjkftdbx digitalcoding digitaldesire disksvolumes
djbarabashka djccnfyjdktybt djcgjvbyfybt djdfhekbncgc dkfcntkbyrjktw dkflbckfdxbr dkflbvbhcrbq dkflbvbhjdbx
dkflbvbhjdyf dkflcjrjkjdcrbq dktcehjlbkfcm dnepropetrovsk dodecahedron doityourself dolbydigital
dolcegabbana dontworrybehappy doppelganger doppleganger dragonballgt dragonmaster dragonslayer dreamtheater
driversignin dskscsgslscns dtkbrjktgysq dumspirospero dvtcntyfdctulf dzxtckfdjdbx dzxtckfdjdyf eapfeilstick
easypaygroup edwardcullen efwewefwewer ehbyjnthfgbz ekaterinburg ekmnhfabjktn electrohouse elenagilbert
elenasmirnova elitedollars eljdjkmcndbt elvispresley emyeuanhnhieulam encyclopedia entershikari
entertainment entrepreneur eodcrackhead epevfrbyfhenj esqueciasenha estabilizador euamominhafamilia
euamominhamae euamominhavida euteamodemais euteamomuito everybodylies exgirlfriend experimental exportnation
eybdthcfkmysq faizarecords familiasilva fargifiction fdnjpfgxfcnb fdnjvfnbpfwbz fernandotorres fgghjrcbvfwbz
fghjrcbvfwbz fgjrfkbgnbrf fictionfargi finalfantasy firemanhaztm fkmnthyfnbdf fktrcfylhjdb fktrcfylhjdbx
fktrcfylhjdf fktrcfylhjdyf flagfootball flamethrower flvbybcnhfnj flvbybcnhfnjh flvbybcnhfwbz foreveralone
foreveryoung fountainhead frankandsherry frankenstein franklinnilknarf franknfurter frederiksberg
frederikshavn freepalestine freetrafficworld freightliner friedchicken friendinvite friendsforever
frodobaggins fussballverruckte fwwrjqcjnjyf fynfyfyfhbde fyyffktrcttdyf gbhfvblfkjkrf gbplfnsqgfhjkm
gbpltwgfhjkm generalsetti gergdsfgedhjdrg gfhfkktkjuhfv gfhfkktktgbgtl gfhfktkbgbgtl gfhfktkbuhfvv
gfhfktkjuhfv gfhfktkktgbgtl gfhfktktgbgtl gfhfktktgsgtl gfhjkmghjcnjq gfifrjcnbiby gfifvtldtltdghjcnjkfgjxrf
ghbdfnbpfwbz ghbdtnbrdctv ghbdtnfylhtq ghbdtnhjvfirb ghbdtnrfrltkf ghbdtnvtldtl ghbhjljdtltybt ghfdjgbcfybt
ghjabkfrnbrf ghjabkfrnjhbq ghjatccbjyfk ghjbpdjlcndj ghjcdtnktybt ghjcgtrnvbhf ghjcnhfycndj ghjcnjckfdrf
ghjcnjgbjyth ghjcnjgbpltw ghjcnjgfhjkm ghjcnjghbrjk ghjcnjqgfhjkm ghjcnjrdfibyj ghjcnjrdfityj ghjcnjrhbdjq
ghjcrehjyjbl ghjivfyljdrf ghjktnfhcrfz ghjnbdjcnjzybt ghjotghjcnjuj ghjtrnbhjdfybt ghjuhfvekmrf ghjvbcrebntn
ghjybryjdtybt ghostbusters ghtcnegktybt ghtdtlvtldtl ghtgjlfdfntkm ghtlghbybvfntkm ghtphtybtcerfv
giannicontessa gjgeufqhjvfyfzif gjikbdctyfabu gjkbghjgbkty gjkmpjdfntkm gjkysqgbpltw gjkysqghbdjl
gjlgjkrjdybr gjrfghblehjr gjrtvjygbrfxe gnbwfcxfcnmz gnthjlfrnbkm godzillaslpo goodmoodfood googlecheckou
granadaptfcor grandchildren grandtheftauto grassisgreen greatbritain greenlantern greenmonster gregoryhouse
grfgsfhgdhgfd grizzybusted gtasanandreas gthdjghbxbyf gthdjrkfccybr gthdjvfqcrfz gthgtylbrekzh gthlbvjyjrkm
gthtdjgkjotybt gthtgjldsgjldthn gthtljpbhjdrf gthtpfuheprf gthtrfnbgjkt gtnhjgfdkjdcr gtnhjpfdjlcr
guidinglight guitarmegafake guitarplayer gunsandroses gygypyfyyyposhy hakunamatata handkerchief hangingplant
hannahmontan hannahmontana hanterstrely happygilmore happygolucky happynewyear happytreefriends
harleydavidson harleydevidson harmankardon hastalavista haveaniceday hbptyiyfewth hbrbnbrbnfdb heartbreaker
heccrbqcnbkm heckfydrjynfrnt hedimaptfcor hekbnrfrdctulf hellobrother hellogoodbye herrderringe
hesoyamaezakmi hesoyamkjkszpj hfirstptfcor hgdxtgttgfdtdtes hiltonptfcor hitsboosterpro hjccbzxtvgbjy
hjpjdsqckjybr hockeyplayer hogtieddazed hojeetercafe holacomoesta homersimpson homesweethome hrtheyethsttrh
hsrjdlvbnhbq htcnhernehbpfwbz htrdbtvgjvtxnt htutcnhfnehf huddersfield iammillioner iamsuccessful
iamthewalrus iamthewinner ichliebedich identificati idontloveyou ihatehackers ihopaskavesi ikfcfifgjijcct
ilikechicken ilikedressingup iliketurtles ilovefootball ilovefriends iloveladygaga ilovemyfamily
ilovemyfriends ilovemymother ilovemyschool ilovenatasha ilovethisgame iloveyoubabe iloveyoubaby iloveyoupker
ilyuminnaciya includecatal incredibleguest incrediblereview independence independenci independente
independient indianajones infinityward infinitywing informatique ingaforptfcor ingodwetrust installation
intelceleron intellectual intelligence intelpentium internaciona internacional internationa international
internationale intervention invinoveritas irinaivanova irjkmyfzajhvf iseedeadpeople itiswhatitis
jabbawockeez jackinthebox jacksonville jahrastafari jakethesnake janetjackson jariknatasha javaxishvili
jedemdasseine jennajameson jenniferrefinnej jensenackles jesseluotonen jessicawhite jesuseocaminho
jesuseuteamo jesuskristus jesuslovesme jktrcfylhjdbx jlyjdhtvtyyj jlyjrkfccybr jlyjrkfccybrb joffustoffin
johannesburg johnnybegood jonasbrother jonasbrothers joshhartnett justinbieber justinkislyanka juytneibntkm
jxtymghjcnjq jxtymrhfcbdsq kaiserslautern kalinkamalinka kaylynnmarie kbpfhtvfhxer kbytqrfhekbn kbytqrfufdyj
kbytqrfujdyj keyfrhfcjnrf kfgjxrfljxrf khuljasimsim kindergarden kingdomhearts kingsofmetal kjhtdstfuyhil
konstantinos konstantinov konstantinovna krasilnikova kristinochka kturjbghjcnj kucinggarong
kumarsouravarzoo kurosakiichigo kzcmrbvfczcmrb lasnaloveafrosja laurelindorenan lavidaesbell lavieestbelle
lbaathtywbfk lbvfvzcybrjd leavemealone leopoldxyilo lessthanjake lfhbyfjcnhjd libertadores lightinthebox
likanelicane lizardstresser lkbyysqgfhjkm locdogdontstop lolfriendslaugh lollerskates lolsmileyface
loseyourself louisvuitton loveandpeace lovebeloreck lovemetender lovemyfriends ltdcndtyybwf ltpbyajhvfwbz
ltqcndbntkmyj luisfernando luvbekkikkevbul lytdybrbdfvgbhf lytghjgtnhjdcr lyublyutebya mademoiselle
madscientist magicolivorno mamailoveyou manchesterunited marcoantonio mariaantonia mariaeduarda
marilynmanson marlonbrando maryseforever maslennikova massimiliano maurolarastefy maxwellhouse mchedlishvili
medalofhonor mediterraneo mehanizacija meilesjegaxxl memyselfandi meparishvili mercedesbenz mersacenforce
methamphetamine metropolitan metropoliten michaeldelaila michaeljackso michaeljackson michaeljacksonj
michaeljorda michaeljordan michelangelo mihailliahim mihaisurleanu mihamihamiharap millyisloppy mimamamemima
mindiashvili minhafamilia minhafelicidade minimaltrust miroshnichenko misericordia mishaoooyeah
misterzaklady mitochondria mittelscurry miyvarxarani modernwarfare moneyfornothing monsterhunter
morganstanley mortalcombat mortalkombat motorcontrol mountainbike mozilafirefox mozillafirefox msorcloledbr
mushroomhead musicismylif myassishappy mychemicalromance mycompnetwork mycroftholmes mylenefarmer
myliveisjail myponycancelled narimanisayev narutouzumaki navuhodonosor nbkbvbkbnhzvlbz nbvfijdckfdf
necronomicon necronomikon needforspeed negfzvfkjktnrf neizvestnost nekronomikon nemmondommeg networksetup
neversaymypassword neversayneve neversaynever nevershoutnever newandimproved newfoundland newlifebegins
nhbfyuekzwbz nhbujyjvtnhbz nhbybnhjnjkejk nhecsyfujkjdt nhfdfytyfhrjnbr nhfycajhvfnjh nhfycajhvfwbz
nhfycajhvths nhfycrhbgwbz nhfyrdbkbpfnjh niemtelletmein niezapominajka nightcrawler nightstalker
nikolozinika nineinchnails nissanskyline nissanskylinegtr nitroglicirin njkmrjlkzvtyz njkthfynyjcnm
njxrfrbgtybz nondriversig nosceteipsum nosforeverever ntnhflmcvthnb nuncateolvidar odinochestvo odnoklasniki
odnoklassnik odnoklassniki oksanamalushka ololotrololo omegamircolaura ontheoutside opernkleider
opezassociateslb optimusprime optionaldirs opusdeijunior orangecoffee orangemonkey orientepetroler
ornitorrinco ourladypeace ovchinnikova overwhelming ovsyannikova ozzyosbourne pabloescobar pamelarafter
papagepetteo papinadochka paradiserios parainfluenza paralelepiped parallelepiped passwordcorner
passworddrowssap passwordptfcor passwordstandard peaceandlove pedrolucasmunhoz pennsylvania perasperaadastra
perezagruzka perfectexploiter perfectworld perseverance peterborough petrozavodsk pfvtxfntkmyj philadelphia
philipdannypaul photographer pincopallino pineapplecou pjkjnfzjctym plasticfloor pleaseletmein plhfdcndeqnt
polipropilen poopiebrains porschecayenne poshlivsenahuy powerlifting powerrangers preciousprotection
prevedmedved privatejayla privetkakdela professional professionaltools prostigospodi prostokvashino
prostoyparol psychosocial ptktyjljkmcr ptybnxtvgbjy punksnotdead purpanptfcor purplemonkey puteshestvie
pyfvtybnjcnm qazwsxedcrfvtgby qazwsxedcrfvtgbyhn qazwsxedcrfvtgbyhnujm quadrifoglio queroveragora
questpistols queteimporta quiveringotter qwertyonline qwpoaslkzxmn raailgrinder radhakrishna radiotehnika
ragstoriches raidersofthelostark rainbowskittles rakkausrunot rambrushadow rbytvfnjuhfa rdewulzvchjz
rdfkbabrfwbz refridgerator refrigerator regeneration registration rekmnehjkjubz relationship
relaxwebbewxaler remotedeskto reqghjccsogfcc rerfhfxfkjcm residentevil resurrection revolutiontt
rfhfdfyrfhbyf rfkbyfrhfcyfz rfkbyrfvfkbyrf rfkzrfvfkzrf rfnfchjafptvkb rfnzktyflecb rhbgnjuhfabz
rhbvbyfkbcnbrf rhenjqgfhjkm rhfcjnektxrf rhfcjnfcgfctnvbh rhfcyfzifgjxrf rhfcyjgthjdf rhjrjlbkutyf
rhtcnbycrjuj rikitikitavi riodejaneiro rjcvjgjkbnty rjkktrwbjyth rjntkmybrjdf rjvveybrfwbz rjyabuehfwbz
rjycbcntywbz rjycnfynbyjdf rjycnfynbyjdyf rjyutybfkmyjcnm rkjybhjdfybt rktyjdsqkbcn rmracinggnicarmr
robertpattinson rockohamster rocksmysocks rogyansamehali rollercoaster rollingstone rollingstones
rollingthunder romantorenkov romasxodizaxlebo rompecorazone rumpelstiltzkin runesofmagic sagmicrosoft
salocaluimsg salvadordali samayamilaya samsungnokia sandervandoorn sanfrancisco sanidtrshyrd sansebastian
santabarbara sasukeuchiha satisfaction scandinavian schallapatapan schastlivaya schnickschnack schoolgirlie
scorpionking secretpassword seemnemaailm selfsigncert senbonzakura seniseviyoru seniseviyorum sergeypronin
severodvinsk severussnape shabandaryant shadowmaster sharpshooter shemhamforash showmethemoney silmarillion
silverbullet silversurfer silvidvebuio sinhrofazatron skafiskafnja skateboardin skateboarding skipmissingf
skorobogatova sleepyhollow sliveddevils smashthestate smokingteens smolinnikita snowboarding sobrenatural
sojesussalva sokolovskaya somepassword sonnenschein sonyericsson sonypictures sophiekitten soundblaster
sovershenstvo spartakmoscow spatarikanec speakersystem spectrumonline spectrumsonline spidermonkey
spinningwheel splashdownfire splatterhouse splintercell sportscenter sregnarrangers ssallonnikki
stairwaytoheaven stanyukovicha stinkyfinger stitchpuller stormbringer straightedge stratocaster stratovarius
strawberries streetfighter streetracing stripclublist subaruforester subaruimpreza successfully supercharged
supercutekawaii supernatural superpassword svetlanochka sylviarafael systemofadow systemofadown takingoverme
taokhongbiet tdutybqjytuby technologies televocomigo temppassword tequieromuch testosterone tetragrammaton
tfjunwptzsjp thaisaparecida thaiseuteamo thanksgiving thatmeansrevenge thcgctvccnncc thebluescene
thecakeisalie thechampaloushi thechosenone thedarkangel thedarkknight theforceunleashed thehabibshow
thejawjaster thekingofkings thelanghipool thelastwortex thepacattack thermonuclear thessaloniki
theundertaker theworldismine theworldisyours theyoungones thierryhenry thinkaboutit thisinstance
thisisapassword thisismycode thisismylife thisismypassword thisisstupid thisweekinpalestine thomasrestart
threatenedagrip threedaysgrace threelittlebirds threestooges thrillseeker throwyourassout thunderbirds
thunderbunnie thundercloud thunderpants thunderstorm thunderstruck thxthxcancelled tiagooliveira
ticketmaster tigersauburn tigolbitties tigralubludiko tilllindemann timberwolves timesofindia tinttivintti
tinygargoyle tktyfghtrhfcyfz tlbycndtyyfz tlbycndtyysq tlzcerfjgfcty tobeornottobe tomandthecats
tommyheavenly toomuchsugar torontootnorot torremolinos totalcommander tourdefrance toyotacelica toyotachaser
toyotatacoma tracymcgrady trafbeezhzush trafficexchange trafficforme trafficracer trafficwonderland
trahtenburger trailblazers trailertrash trainspotter trancemission tranexamicacid trankvilizator
transcendere transformator transformeri transformers translatability transplantation transserfing
travelinstyle treborrobert trepescienucachisso trewgfgsgtht trfnthbyeirf triagrutrika triderredirt
triggerhappy trinitrotoluol trishstratus tristaobolag tritonstudio trktsmpzyqqy troublemaker troubleshooter
trungsdesire tryuioedsasr tujdtkbxtcndj tupacamarushakur turbocharged turbulentnost turkmenistan
tutinhazinha tuxifiedowns tvkittdarkange twilightlove twilighttennispenguins tyljrhbyjkju typeonegative
tywbrkjgtlsz ubybznekkbyf uchihamadara uchihasasuke udkzarniamov ufkbyfdbrnjhjdyf ufkbyfgtnhjdyf
ufyttdhfabcjdbxnbveh uhbifcjrjkjd uhbujhbqktgc uhbyltkmdfkml uhlvuhlvlove uhtntkmvfhufhbnf uhtxfcvjkjrjv
ujcfdnjljhyflpjh ujcgjlbgjvbkeq ujujkmvjujkm ultimatodore umbropumasuper unattendswit unbelievable
understandin unendlichkeit unforgettable unitedkindom unitedsheffield unitedstates universalnyj universidade
universitari universitario unpassworded untouchables usamabenladen usernameemanresu uthjbvtxfbvfubb
uthvfybzrfekbnw utjcbyrkbyfkm utjhubtdcrfz utopiahillhorses utybfkmyjcnm uzumakinarut uzumakinaruto
vacaegalinha vadimpustovoitov vageliskvizatz vaitomarnocu valentinchik valentinchoque valentinovna
valeriyalove valerkolomakin vampirelover vandematharam vanyarespekt vardiashvili varfolomeeva
vashthestampede vasilevskaya vasmediagroup vbhdctvevbhe vbhdjdctvvbht vbhghtrhfcty vbhjckfdfrfhgjdbx
vbhjdjpphtybt vbhjiybxtyrj vbirfrjcjkfgsq vbirfyfctdtht vbkfyxtvgbjy vbkkbjyljkkfhjd vbnhjafyeirf
vbnhjgjkbnty vbrhjdjkyjdrf vbrrbvfechekbn vbybcnthcndj vbycbytzhfnfv vbyuhtkmcrfz vecjhjghjdjl velociraptor
venglovskaya venividivici vennadgrimmid veretennikov verification veritasmaster veronicamars vfckjdcntgfy
vfcnthbvfhufhbnf vfcnthcgjhnf vfhbyfrhfcjnrf vfhbzbdfyjdf vfhbzrepytwjdf vfhnjdcrfzrjirf vfibyjcnhjtybt
vfifbvtldtlb vfifbvtldtlm vfifcfifyfnfif vfirfrfrfirf vfkmxbrcgfkmxbr vfktymrfzcexrf vfrcbvrereirf
vfrcbvrfhekbn vfrcfyfkjdbx vfrfhrbybkmz vfubcnhfnehf vfuybnjujhcr vfvfgfgflbvf vfvfvbkfhfve vfvfvskfhfve
vfvjxrfbgfgjxrf vfvjxrfgfgjxrf vfxrfnzrjgyt vfylfhbyjdsq victorvaldes vidanovaagora vidasaudavel
vijivaetsilni villavicencio vinnythepooh viperneoboom virginiabeach virginiatech virgoismylogo vitobmweshki
vittusaatana vivalasvegas vivatanarchy viviannguyen vjhcrfzpdtplf vjhjpbcjkywt vjhtdjkyetnczhfp
vjltkbhjdfybt vjqcegthgfhjkm vjqfyutkjxtr vjqgfhjkmvbh vjqlbyjpfdhbr vjqvfktymrbqvbh vjqyjdsqgfhjkm
vkontaktebuggy vkontaktedrug vladimirovich vladimirovna vladimirqwerty vladreghbzyjd vmestenavsegda
vocevirousaudad vovkavcarstve voznesenskaya vsebudethorosho vsebudetxorosho vsirfyjheirf vtnfvatnfvby
vtnhjgjkbnty vtufcgjbkvtuf vtyltkttdrfrfhf vtyzpjdenbkmz vtyzpjdendfyz vtyzpjdenrfnz vtyzpltcmytn
vulcanarcher vytdctulfdtptn waitandbleed walesonskilz walkietalkie warcraftrenat wariklowarik warringbirdl
warriorwithin wasteburnaby wasteofthyme watashibaldesu watashiwadesuka wazzkaprivet wbrkfvtyskyblue
weaknesspays weatherstorm websolutions websolutionssu weightlifting weihnachtsbau weihnachtsbaum
weihnachtskugel weihnachtsmarkt welcometohell welcomtohall werfgfhjkmyf werkzoekende westcoastcustoms
westvirginia wfhtujhjlwtd whackomelinda whatisthemat whattimeisit whiskeydynomite whiteandnerdy whitestripes
whitezazabrowny whosyourdaddy whysoserious wildonesrocks wildorchidsa wildpassword wildwildwest willscarlett
windowsthebig windowsvista winniethepooh winstonlights wisdomhunter wisinyyandel withintemptation
wmalbforever wmnnwlhtscuclh wolfgangschatz wolverhampton wonderfullife wonderfulworld wootimagrint
worldcontent worldoftanks worldofwarcraft worldofwarkraft wrenchtoolman wrestlemania xeqdpkjvftim
xthtlybxtyrj xthtpnthybbrpdtplfv xthybktdcrfz xthyfzgfynthf xthysqdjmamba xtkghjcnjxtk xtkjdtrvjktrekf
xtkjdtxtcndj xtvgbjyfnvbhf xxbbzzccaaxx xxgangsterxx xxkazantipxx xyivzlomaesh xyuvzlomaesh yalublusebya
yalyublyusebya yankapartizanka yasserarafat yatebyalublu yazinabecobra ybrbnfhjvfyfnfif ybrbnfkexibq
ybrfrjujgfhjkz ybrjkfqbdfyjdbx ybrjkfqrjdlbvf ybrjveytdthm ybrnjrhjvtyfc ybrnjytdpkjvftn ybrnjytepyftn
yeahsurewhatev yecgaauzumymw yehufnbytujh yenrollorney yfcheyfirjke yfcntyfckfcntyf yfcytljujyzn
yfhenjepevfrb yfhfibrfvfhe yfhrjrjynhjkm yfljdsbuhfnm yfnfifgjgjdf yfnfifvehfijdf yfrecbdsrecb
yfujhirtcbltkrjhjkm yjdfzcnhfybwf yjdfzcnhfybxrf yjdjhjccbqcr yjdjtgjrjktybt yjdjvjcrjdcr yjdjxthrfccr
yjdtqibqgfhjkm yjhvfkmysqgfc yjvthgfcgjhnf yjvthntktajyf ymirotvorenie youaremylove youarethekingnoob
youcantseeme youknowyouloveme youngandrestless youngestamateurs yourannoying yourbunnywrote
yourguardianangel yourmumacath ytbpdtcnyjcnm ytcbydtxtckfd ytdctnfrghjcnj ytghjcnjgfhjkm ytgjdnjhbvfz
ytgjdnjhbvsq ytjghtltktyyjcnm ytnevtyzgfhjkz ytpfdbcbvjcn ytpfdbcbvjcnm ytpkfvfticerf ytrhjyjvbrjy
ytrnjrhjvtyfc ytujybntvtyz ytyfljgfhjkz yukinobukano yusranmonique zabolotskaya zackdelaroch zagulinpasha
zaqwsxcderfvbgtyhn zcegthfynjif zcfvfzcfvfzcfvfz zcfvfzcxfcnkbdf zcfvfzcxfcnkbdfz zcfvfzghbrjkmyfz
zcfvfzkexifz zcfvfzrhenfz zcfvfzrhfcbdfz zcfvsqkexibq zcfvsqrhenjq zczrefrection zenitforever zevfvslehjxrf
zghjatccbjyfk zghjcnjcegth zghjcnjgfifujleyjd zgjikfdvfufpby zhangjianwei zhangyuanlomg zhekanovikov
zimbabweewbabmiz zkenmitxtvns zkjvfkcntrkj znfrfzrfrfztcnm zolotinochka zombiehunter zorassapphire
zrhenjqxedfr zvezdananebe zwiebelsuppe zxcvbnmqwasa
`

const COMMON = new Set(`${WORDS} ${LONG}`.trim().split(/\s+/))
