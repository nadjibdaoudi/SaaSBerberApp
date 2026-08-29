const fs = require('fs');
const path = require('path');

const servicesDir = path.join(__dirname, 'src/services/supabase');

function rewriteService(filename, entityName, tableName) {
    const filePath = path.join(servicesDir, filename);
    if (!fs.existsSync(filePath)) return;
    
    let content = fs.readFileSync(filePath, 'utf8');
    
    // Check if it already has supabase imported
    if (!content.includes('import { supabase }')) {
        content = `import { supabase } from '../../lib/supabase';\n` + content;
    }

    // Replace the mock implementation with Supabase calls
    // For simplicity, we just replace the exported service object.
    
    const regex = new RegExp(`export const ${entityName}Service = {.*?};`, 's');
    
    const supabaseImplementation = `export const ${entityName}Service = {
  subscribeTo${entityName.charAt(0).toUpperCase() + entityName.slice(1)}: (callback: (data: any[]) => void) => {
    supabase.from('${tableName}').select('*').then(({ data, error }) => {
      if (error) console.error('Error fetching ${tableName}:', error);
      if (data) callback(data);
    });
    
    const channel = supabase.channel('custom-all-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: '${tableName}' }, (payload) => {
        supabase.from('${tableName}').select('*').then(({ data }) => {
          if (data) callback(data);
        });
      })
      .subscribe();
      
    return () => {
      supabase.removeChannel(channel);
    };
  },
  get${entityName.charAt(0).toUpperCase() + entityName.slice(1)}s: async (): Promise<any[]> => {
    const { data, error } = await supabase.from('${tableName}').select('*');
    if (error) throw error;
    return data || [];
  },
  get${entityName.charAt(0).toUpperCase() + entityName.slice(1)}: async (id: string): Promise<any | null> => {
    const { data, error } = await supabase.from('${tableName}').select('*').eq('id', id).single();
    if (error) throw error;
    return data;
  },
  add${entityName.charAt(0).toUpperCase() + entityName.slice(1)}: async (item: any): Promise<string> => {
    const { data, error } = await supabase.from('${tableName}').insert([item]).select().single();
    if (error) throw error;
    return data.id;
  },
  update${entityName.charAt(0).toUpperCase() + entityName.slice(1)}: async (id: string, item: any): Promise<void> => {
    const { error } = await supabase.from('${tableName}').update(item).eq('id', id);
    if (error) throw error;
  },
  delete${entityName.charAt(0).toUpperCase() + entityName.slice(1)}: async (id: string): Promise<void> => {
    const { error } = await supabase.from('${tableName}').delete().eq('id', id);
    if (error) throw error;
  },
};`;

    if (content.match(regex)) {
        content = content.replace(regex, supabaseImplementation);
        fs.writeFileSync(filePath, content);
        console.log(`Rewrote ${filename}`);
    } else {
        console.log(`Could not find export for ${filename}`);
    }
}

rewriteService('clients.service.ts', 'clients', 'clients');
rewriteService('employees.service.ts', 'employees', 'employees');
rewriteService('services.service.ts', 'services', 'services');
rewriteService('appointments.service.ts', 'appointments', 'appointments');
rewriteService('products.service.ts', 'products', 'products');
rewriteService('expenses.service.ts', 'expenses', 'expenses');
rewriteService('offers.service.ts', 'offers', 'offers');
