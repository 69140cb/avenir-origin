-- Retrait des données d'exemple (demo=true) : clients et ventes
update ao_docs set data = coalesce((select jsonb_agg(x) from jsonb_array_elements(data) x where not coalesce((x->>'demo')::boolean,false)),'[]'::jsonb), updated_at = now() where key in ('clients','vdocs');
