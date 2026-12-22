// Ajoute la capacité Bluetooth au manifeste du paquet Store (appelé par electron-builder).
const fs = require('fs');
module.exports = async function (chemin) {
  let xml = fs.readFileSync(chemin, 'utf8');
  if (!/DeviceCapability Name="bluetooth"/.test(xml)) {
    xml = xml.replace('</Capabilities>', '  <DeviceCapability Name="bluetooth"/>\n</Capabilities>');
    fs.writeFileSync(chemin, xml);
  }
  console.log(xml);
};
