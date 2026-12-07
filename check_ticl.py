from scripts.db import supabase

r = (
    supabase.table("companies")
    .select("*")
    .eq("symbol", "TICL")
    .execute()
)

print(r.data)