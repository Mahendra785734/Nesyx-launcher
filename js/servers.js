/* ============================================================
   POPULAR SERVERS shown on the Home page, ranked by players. Edit this list freely.
   name     server name
   address  the server's Eaglercraft WebSocket address (wss://...). Leave "" if unknown: Join is then disabled.
   versions the game versions the server accepts, shown on the card (e.g. "1.8 – 26.3")
   version  which launcher version to join with: an id from clients.js (e.g. "1.8.8", "1.12.2", "26.3")
   desc     one short line about the server
   color    colour of the letter icon (any CSS colour)
   icon     optional: path to your own icon image, e.g. "images/servers/myserver.png"
   Player counts are read live from each server when the browser allows it; nothing is made up.
   ============================================================ */
window.SERVERS = [
  {name:"BagelSMP", address:"wss://top.bagelsmp.com", versions:"1.21 – 26.x", version:"26.3", color:"#e9b35f",
   desc:"Survival SMP with an economy and shops, PvP and raiding, teams and regular events."},
  {name:"ArchMC", address:"wss://arch.mc", versions:"1.8 – 26.3", version:"1.8.8", color:"#3fb6c9",
   desc:"A big network with lifesteal, bedwars, skywars, KitPvP, prison and more."},
  {name:"VoidsentMC", address:"wss://mc.voidsent.net", versions:"1.8 – 26.x", version:"1.8.8", color:"#7b5cf0",
   desc:"Multi-mode network: factions, PvP, and survival with land claims, dungeons and custom bosses."},
  {name:"Strength Network", address:"wss://strengthnetwork.org", versions:"1.7 – 26.2", version:"1.8.8", color:"#e5484d",
   desc:"The Strength Network, at strengthnetwork.org."}
];
