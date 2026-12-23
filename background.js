let mbfcData = [];
let allsidesData = [];

async function loadData() {
  try {
    const [mbfcResponse, allsidesResponse] = await Promise.all([
      fetch(chrome.runtime.getURL("data/mbfc_data_converted.json")),
      fetch(chrome.runtime.getURL("data/allsides_data_converted.json"))
    ]);

    mbfcData = await mbfcResponse.json();
    allsidesData = await allsidesResponse.json();

  } catch (err) {
    console.error("Failed to load data:", err);
  }
}

const dataReady = loadData();

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "GET_MBFC_DATA" || msg.type === "GET_ALLSIDES_DATA") {
    dataReady.then(() => {
      sendResponse(msg.type === "GET_MBFC_DATA" ? mbfcData : allsidesData);
    });
    return true;
  }

  if (msg.type === "GET_BADGE_STYLES") {
    fetch(chrome.runtime.getURL("badge.css"))
      .then(response => {
        if (!response.ok) throw new Error("Badge stylesheet request failed: " + response.status);
        return response.text();
      })
      .then(sendResponse)
      .catch(error => {
        console.error("Failed to load badge styles:", error);
        sendResponse(null);
      });
    return true;
  }

  if (msg.type === "OPEN_SOURCE_URL") {
    chrome.tabs.create({ url: msg.url });
  }
});