import {NOW,writeScene} from './scene.mjs';
// Montreal, seeded from nine bands and followed outwards. Every other band here is tied to another one by a published source
const W='https://en.wikipedia.org/wiki/',X='https://exclaim.ca/music/article/',sounds=['Punk and hardcore','Indie rock and pop','Dance-punk and noise','Psych and roots','Metal','Post-rock and chamber'];
// key: name, start, end, sound (null if not sorted), source, unconfirmed dates?, home if not Montreal
const B={
// The first nine
uni:['The Unicorns',2000,2004.97,1,W+'The_Unicorns'],
arc:['Arcade Fire',2001,NOW,1,W+'Arcade_Fire'],
isl:['Islands',2005,NOW,1,W+'Islands_(band)'],
sis:['Sister Suvi',2005,2009.8,1,'https://last.fm/music/Sister+Suvi/+wiki'],
tun:['Tune-Yards',2006,2009,1,W+'Tune-Yards',1],
tal:['Think About Life',2005,2012,2,W+'Think_About_Life'],
pla:['Plants and Animals',2003,NOW,1,W+'Plants_and_Animals'],
tel:['Telefauna',2004,2008,1,W+'Adam_and_the_Amethysts',1],
duk:['Dukes of the Archipelago',2007,2008.95,1,'https://nowtoronto.com/music/murder-ford-monument/'], // years confirmed by someone who was there
// Fanning out
clu:['Clues',2007,2011,1,W+'Clues_(band)'],
hid:['The Hidden Words',2011,2013,null,W+'Clues_(band)',1],
mfm:['Murder Ford Monument',2009,2010.95,1,'https://www.sonicbids.com/band/murderfordmonument/',1], // the Dukes under a new name
ctz:['CTZNSHP',2011,2016,1,'http://www.midnightpoutine.ca/music/2011/12/11_up-and-coming_montreal_bands_of_2011/',1],
val:['Valleys',2005,2013.95,3,'https://sonicbids.com/band/valleys',1],
dor:['Dorian Hatchet',2005,2006.95,1,'http://telefauna.blogspot.com/2006/11/',1],
mix:['Mixylodian',2006,2009.95,1,'http://telefauna.blogspot.com/2006/11/',1],
par:['Parlovr',2006,2013.95,1,W+'Parlovr',1],
say:['Say It Stranger',2004,2007.95,1,'https://www.saidthegramophone.com/archives/2004_10.php',1],
cor:["Th' Corn Gangg",2005,2006,null,W+'Islands_(band)',1],
mir:['Miracle Fortress',2005,NOW,1,W+'Miracle_Fortress'],
ada:['Adam and the Amethysts',2004,2012,3,W+'Adam_and_the_Amethysts'],
pat:['Pat Jordache',2010,2012,1,'https://cstrecords.com/pages/pat-jordache',1],
dis:['Dishwasher',2006,2008,null,X+'socalled_kali_dishwasher_miracle_fortress_magnus-friendship',1],
moz:["Mozart's Sister",2011,NOW,1,W+'Mozart%27s_Sister_(musician)',1],
sha:['Shapes and Sizes',2008,2010.95,1,W+'Shapes_and_Sizes',1,'Victoria'],
mag:['Magic Weapon',2005,2009.95,1,W+'Magic_Weapon'],
sun:['Sunset Rubdown',2005,2009.9,1,W+'Sunset_Rubdown'],
wol:['Wolf Parade',2003,NOW,1,W+'Wolf_Parade'],
han:['Handsome Furs',2006,2012.38,2,W+'Handsome_Furs'],
meg:['Megasoid',2007,2009.95,null,W+'Megasoid',1],
fif:['Fifths of Seven',2005,2005.99,5,W+'Fifths_of_Seven',1],
pon:['Pony Up',2003,2009.95,1,W+'Pony_Up',1],
ang:['Les Angles Morts',2004,2006.95,2,'https://sayanythingsyndrome.blogspot.com/2006/05/les-angles-morts.html',1],
aid:['AIDS Wolf',2003,2012.2,2,W+'AIDS_Wolf'],
geo:['Les Georges Leningrad',1999,2007,2,W+'Les_Georges_Leningrad'],
wea:['We Are Wolves',2000,NOW,2,W+'We_Are_Wolves'],
duc:['Duchess Says',2003,NOW,2,W+'Duchess_Says'],
bel:['Bell Orchestre',1999,NOW,5,W+'Bell_Orchestre'],
luy:['The Luyas',2006,NOW,1,W+'The_Luyas'],
tor:['Torngat',2001,NOW,5,W+'Torngat_(band)'],
lit:['Little Scream',2010,NOW,3,W+'Little_Scream'],
lan:['Land of Talk',2006,NOW,1,W+'Land_of_Talk'],
suu:['Suuns',2007,NOW,3,W+'Suuns'],
bar:['The Barr Brothers',2006,NOW,3,W+'The_Barr_Brothers'],
wat:['Patrick Watson',2000,NOW,3,W+'Patrick_Watson_(musician)',1],
dea:['The Dears',1995,NOW,1,W+'The_Dears'],
sta:['Stars',2003,NOW,1,W+'Stars_(Canadian_band)',1,'Toronto'],
hig:['The High Dials',2003,NOW,3,W+'The_High_Dials'],
bes:['The Besnard Lakes',2003,NOW,3,W+'The_Besnard_Lakes'],
god:['Godspeed You! Black Emperor',1994,NOW,5,W+'Godspeed_You!_Black_Emperor'],
smz:['Thee Silver Mt. Zion Memorial Orchestra',1999,2014,5,W+'Thee_Silver_Mt._Zion_Memorial_Orchestra'],
fly:['Fly Pan Am',1996,2005.95,5,W+'Fly_Pan_Am'],
pas:['Pas Chic Chic',2006,2008.95,3,W+'Pas_Chic_Chic',1],
hrs:['Hrsta',2001,NOW,5,W+'Hrsta'],
esm:['Esmerine',2000,NOW,5,W+'Esmerine'],
hng:['Hangedup',1999,2012,5,W+'Hangedup',1],
set:['Set Fire to Flames',2001,2003.95,5,W+'Set_Fire_to_Flames'],
sac:['Sackville',1994,2001,3,W+'Sackville_(band)']};
const id=Object.fromEntries(Object.keys(B).map((k,i)=>[k,i]));
// Bands that shared members: band, band, how many people, the year the link starts (when the later band began, if left out),
// 2 if it is only the same name in two sources, not confirmed, and 3 for first-hand memory. No people are named here, on purpose.
const shared=[
['tel','dor',1],['dor','mix',1],['mix','par',1,2006,3],['say','mix',1,2006,3],
['duk','mfm',3],['mfm','ctz',2],['duk','ctz',2],
['uni','isl',2],['uni','cor',2],['uni','clu',1],['uni','hid',2],['isl','cor',2],['isl','hid',1],['cor','hid',1],['clu','hid',1],
['isl','sis',1],['isl','pat',1],['sis','pat',1],['sis','tun',1],
['arc','bel',3],['arc','luy',2],['bel','luy',3],['arc','tor',1],['bel','tor',1],['luy','tor',1],['bel','lit',1],
['arc','clu',1],['arc','ang',2],['arc','aid',1],['ang','aid',1],['ang','clu',1],['clu','tal',1],['ang','tal',1,2007],['arc','tal',1,2007],['arc','wol',2,2004],
['tal','mir',2],['tal','dis',1],['tal','moz',1],['tal','sha',1],['tal','mag',1,2009],['mir','moz',1],['mir','sha',1],['moz','sha',1],
['mir','sun',1,2006],['mir','mag',1],['mag','sun',1,2006],['mir','luy',1],['mir','tel',1],['mir','ada',1],['tel','ada',2],['luy','ada',1],
['mag','sha',1],['mag','pat',1],['sha','pat',1],
['wol','sun',1],['wol','han',1],['wol','meg',1],['wol','fif',1],['sun','fif',1],['sun','pon',1],
['pon','dea',2,2008],['dea','hig',1],['hig','bes',1],['dea','lan',1,2009],['dea','sta',1,2009],['lan','sta',1,2009],
['lan','luy',1],['lan','bar',1,2008],['lan','suu',1,2007,2],['bar','wat',1],['bar','esm',2,2010],
['fif','esm',1],['fif','smz',1],['clu','hrs',1,2008],['aid','hrs',1,2009,2],
['god','smz',3],['god','fly',1,1998],['god','hrs',2],['god','esm',1],['god','set',7],['god','pas',1],['fly','pas',2],['fly','set',2],['pas','set',1],
['smz','esm',1],['smz','hng',1],['smz','hrs',2],['smz','set',2],['smz','sac',2],['hng','sac',2],['hng','hrs',2],['hng','set',1],['hrs','sac',3],['hrs','set',3],['sac','set',1],['esm','set',2]];
const bills=[
['duk','val',2008,'Shared bills, from first-hand memory. Year not confirmed.'],
['mfm','val',2009,'Toured together. Year not confirmed.'],
['mfm','par',2009,'Toured together. Year not confirmed.'],
['mir','mix',2006,'Played Divan Orange, November 28, 2006.'],
['sis','par',2009,'Played Casa del Popolo, January 17, 2009.'],
['sis','mix',2009,'Played Casa del Popolo, January 17, 2009.'],
['mix','par',2009,'Played Casa del Popolo, January 17, 2009.'],
['luy','tun',2008,'Played Casa del Popolo for POP Montreal, October 4, 2008.'],
['luy','ada',2008,'Played Casa del Popolo for POP Montreal, October 4, 2008.'],
['tun','ada',2008,'Played Casa del Popolo for POP Montreal, October 4, 2008.'],
['uni','arc',2004,'Toured together after the first Unicorns album. Year not confirmed.'],
['uni','wea',2003,'Played La Sala Rossa, May 7, 2003.'],
['arc','wol',2003,'First show together, March 2003.'],
['arc','wol',2005,'Wolf Parade opened the Arcade Fire homecoming shows, early 2005.'],
['wol','tal',2005,'Think About Life opened for Wolf Parade on their first US tour, late 2005.'],
['wol','pla',2007,'Played La Sala Rossa, August 27, 2007.'],
['pla','luy',2007,'Played Divan Orange, June 9, 2007.'],
['tal','sta',2009,'Toured together. Year not confirmed.'],
['tal','lan',2009,'Toured together. Year not confirmed.'],
['mir','dis',2006,'Played Friendship Cove, March 4, 2006.'],
['mir','pon',2007,'Played in Ottawa, May 13, 2007.'],
['geo','aid',2005,'Played in London, Ontario, February 15, 2005.'],
['wea','duc',2006,'Toured Europe together, summer 2006.'],
['tun','pat',2011,'Played La Sala Rossa and toured together, May 2011.']];
const venues=[
{n:'Casa del Popolo',h:'Le Plateau-Mont-Royal',k:'Bar and venue',a:2000.7,b:NOW,s:W+'Casa_del_Popolo'},
{n:'La Sala Rossa',h:'Le Plateau-Mont-Royal',k:'Ballroom and venue',a:2001,b:NOW,s:'https://medium.com/themain/history-lesson-la-sala-rossa-41870d1d2453'},
{n:'Divan Orange',h:'Le Plateau-Mont-Royal',k:'Bar and venue',a:2004,b:2018.2,q:1,s:X+'montreal_venue_divan_orange_to_close_next_year'},
{n:'Friendship Cove',h:'Griffintown',k:'Loft and venue',a:2005,b:2010.6,q:1,s:'https://thelinknewspaper.ca/article/the-sinking-of-the-friend-ship'}];
const at={arc:[0],uni:[0,1],ada:[0],wea:[1],wol:[1],pat:[1],pla:[1,2],luy:[0,2],mix:[0,2],sis:[0],par:[0],tun:[0],tel:[1,2],tal:[3],mir:[2,3],dis:[3]};
const aka={tun:'tUnE-yArDs',smz:'A Silver Mt. Zion',ada:'Adam & the Amethysts',hrs:'H\u1E5A\u1E62\u1E6CA',pon:'Pony Up!',god:'GY!BE',duk:'Dukes of Archipelago, Grand Duke Archipelago',ctz:'Citizenship'};
// Shared members with bands on another city's map: the band here, then the name over there
const away=[['wol','Frog Eyes'],['wol','Swan Lake'],['wol','Hot Hot Heat'],['sun','Frog Eyes'],['sun','Swan Lake'],['fif','Frog Eyes'],['fif','Swan Lake']];
const bands=Object.entries(B).map(([k,[n,a,b,g,s,q,h]])=>({n,a,b,g,s,...(q?{q:1}:{}),...(h?{h}:{}),...(aka[k]?{aka:aka[k]}:{}),v:at[k]||[],t:[]}));
writeScene('scene-montreal.json',{town:'Montreal',from:1992,to:2014,checked:'2026-12-29',gap:36,sounds,venues,bands,
  shared:shared.map(([x,y,n,a,k])=>[id[x],id[y],a||Math.floor(Math.max(B[x][1],B[y][1])),n,k||0]),
  bills:bills.map(([x,y,a,w])=>[id[x],id[y],a,a+1,w]),away:away.map(([x,n])=>[id[x],n])});
