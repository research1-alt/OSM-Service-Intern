export default async function handler(req: any, res: any) {
    const MASTER_SHEET_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQ9JdhdhfXumJA_tRoKVu6azf2hBAtQBec_QkRB4R_lNYv6jYwchV3vdzRWQTzAYqOLh24KwsKPQ2Ti/pub?output=csv";
    
    console.log("Fetching Master Sheet...");
    try {
        const response = await fetch(MASTER_SHEET_URL, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; OSM-Service-Bot/1.0)'
            }
        });
        
        console.log("Sheet fetch status:", response.status);
        
        if (!response.ok) {
            console.error(`Sheet Sync Proxy Error: Failed to fetch (Status: ${response.status})`);
            throw new Error(`Cloud access denied (Status: ${response.status})`);
        }
        const csvData = await response.text();
        console.log("Sheet data length:", csvData.length);
        res.setHeader('Content-Type', 'text/csv');
        return res.status(200).send(csvData);
    } catch (error) {
        console.error("Sheet Sync Proxy Error (DETAILED):", error);
        return res.status(500).json({ error: error instanceof Error ? error.message : "Cloud access denied" });
    }
}
