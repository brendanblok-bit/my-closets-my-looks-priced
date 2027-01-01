import { NextResponse } from "next/server";
import { normalizeProductType } from "@/lib/sizes";

async function fetchAllItemsFromApp(): Promise<any[]> {
  try {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const res = await fetch(`${baseUrl}/api/items`, { cache: "no-store" });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function parseArray(raw: any): string[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

const MCP_TOOLS = [
  {
    name: "search_closet",
    description:
      "Search clothing items in the user's digital closet by keyword, closet name, category, or status.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Optional keyword matching brand, color, material, borrower, listing site, or tags."
        },
        closet: {
          type: "string",
          description: "Optional closet name filter (e.g. 'Primary Walk-In')."
        },
        category: {
          type: "string",
          description: "Optional category filter (e.g. 'Shirts', 'Jackets & Coats')."
        },
        status: {
          type: "string",
          enum: ["draft", "listed", "borrowed", "sold"],
          description: "Optional item status filter."
        }
      }
    }
  },
  {
    name: "get_item",
    description: "Get full metadata and pricing details for a single closet item by ID.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "The unique item ID." }
      },
      required: ["id"]
    }
  },
  {
    name: "get_borrowed_items",
    description:
      "List all items currently marked as borrowed or stored in the Borrowed closet, including who borrowed them.",
    inputSchema: {
      type: "object",
      properties: {}
    }
  }
];

function summarizeItem(it: any) {
  return {
    id: it.id,
    brand: it.attributes?.brand || "Unknown",
    category: normalizeProductType(it.attributes?.item_type),
    sub_category: it.attributes?.sub_category || null,
    color: it.attributes?.color || null,
    size: it.attributes?.size || null,
    material: it.attributes?.material || null,
    closet: it.closet || "Primary Walk-In",
    status: it.status || "draft",
    borrowed_by: it.borrowed_by || null,
    listing_sites: parseArray(it.listing_sites ?? it.listing_sites_json),
    retail_msrp: it.pricing?.retail_msrp ?? null,
    estimated_used_median: it.pricing?.estimated_used_median ?? null,
    keywords: parseArray(it.keywords ?? it.keywords_json)
  };
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { id, method, params } = body;

    if (method === "tools/list") {
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: { tools: MCP_TOOLS }
      });
    }

    if (method === "tools/call") {
      const toolName = params?.name;
      const args = params?.arguments || {};
      const items = await fetchAllItemsFromApp();

      if (toolName === "search_closet") {
        const q = String(args.query || "").trim().toLowerCase();
        const matches = items.filter((it) => {
          if (args.status && it.status !== args.status) return false;
          if (
            args.closet &&
            String(it.closet || "Primary Walk-In").toLowerCase() !==
              String(args.closet).toLowerCase()
          ) {
            return false;
          }
          if (
            args.category &&
            normalizeProductType(it.attributes?.item_type).toLowerCase() !==
              String(args.category).toLowerCase()
          ) {
            return false;
          }
          if (q) {
            const haystack = JSON.stringify(summarizeItem(it)).toLowerCase();
            if (!haystack.includes(q)) return false;
          }
          return true;
        });

        return NextResponse.json({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  { count: matches.length, items: matches.map(summarizeItem) },
                  null,
                  2
                )
              }
            ]
          }
        });
      }

      if (toolName === "get_item") {
        const found = items.find((it) => it.id === args.id);
        return NextResponse.json({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: found
                  ? JSON.stringify(summarizeItem(found), null, 2)
                  : JSON.stringify({ error: "Item not found" })
              }
            ]
          }
        });
      }

      if (toolName === "get_borrowed_items") {
        const borrowed = items.filter(
          (it) => it.status === "borrowed" || it.closet === "Borrowed"
        );
        return NextResponse.json({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  { count: borrowed.length, items: borrowed.map(summarizeItem) },
                  null,
                  2
                )
              }
            ]
          }
        });
      }

      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Unknown tool: ${toolName}` }
        },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Unsupported method: ${method}` }
      },
      { status: 400 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Invalid MCP request" },
      { status: 500 }
    );
  }
}