function encrypt(password, link) {
  const shiftChar = (ch, n) => String.fromCharCode(ch.charCodeAt(0) + n);
  const digits = String(password);
  const characters = [...link];

  for (let i = 0; i < characters.length; i++) {
    const amount = Number(digits[i % digits.length]);
    characters[i] = shiftChar(characters[i], amount);
  }

  return characters.join("");
}

function decrypt(password, link) {
  const digits = String(password);
  const characters = [...link];

  for (let i = 0; i < characters.length; i++) {
    const amount = Number(digits[i % digits.length]);
    characters[i] = String.fromCharCode(characters[i].charCodeAt(0) - amount);
  }

  return characters.join("");
}

// Keep the file usable in the browser as the source of encrypt/decrypt,
// while retaining the Node.js generator when run with: node shift.js
if (typeof module !== "undefined" && module.exports) {
  const fs = require("fs");

  function encryptJson(inputFile = "photos-source.json", outputFile = "encrypt.json") {
    const source = JSON.parse(fs.readFileSync(inputFile, "utf8"));
    const copy = JSON.parse(JSON.stringify(source));
    const password = "151225";

    for (const batch of copy.batches) {
      for (const photo of batch.photos) {
        photo.url = encrypt(password, photo.url);
      }
    }

    fs.writeFileSync(outputFile, `${JSON.stringify(copy, null, 2)}\n`);
    console.log(`${outputFile} created from ${inputFile}.`);
  }

  encryptJson();
}
