// @vitest-environment jsdom
import React,{useState} from 'react';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup,within} from '@testing-library/react';
import {get,mutate,exportRecords} from './api/workspace';
import {InventoryBillEditor} from './components/InventoryBillEditor';
import {InventoryLineInput,billPreview} from './components/billing';
import {InventoryPage} from './pages/InventoryPage';
import {ItemSalesReport} from './components/ItemSalesReport';
import {SalesHistory} from './components/SalesWorkspace';
vi.mock('./api/workspace',()=>({get:vi.fn(),mutate:vi.fn(),exportRecords:vi.fn(),url:(path:string,query:Record<string,string>={})=>`/api/workspace/${path}/?${new URLSearchParams(query)}`}));
vi.mock('./context/WorkspaceContext',()=>({useWorkspace:()=>({data:{permissions:{manage_employees:true},branches:[{id:1,name:'Main',status:'Active'}],employees:[]}})}));
vi.mock('./context/AppContext',()=>({useApp:()=>({effectiveBranchId:'1'})}));
const product={id:1,name:'Floor tile',sku:'FT1',unit:'Box',selling_price:'100.00',quantity:'100.000',version:2,active:true,reorder_level:'5',category:{id:1,name:'Tiles'},stocks:[{branch_id:1,quantity:'100.000',version:3}]};
const directory=(results:any[])=>({results,count:results.length,page:1,page_size:15,total_pages:1});
beforeEach(()=>{window.history.replaceState({},'','/inventory');vi.clearAllMocks();vi.mocked(mutate).mockResolvedValue({} as never);vi.mocked(exportRecords).mockResolvedValue(undefined);vi.mocked(get).mockImplementation(async(path,query)=>{
 if(path==='inventory/products')return {...directory([product]),can_manage_products:true,can_adjust_stock:true} as never;
 if(path==='inventory/products/1')return product as never;
 if(path==='product-categories')return {results:[{id:1,name:'Tiles'}]} as never;
 if(path==='sales/items-report'&&query?.view==='buyers')return {...directory([{id:7,product_id:1,sku:'FT1',name:'Floor tile',quantity:'2.000',unit:'Box',gross:'200.00',discount:'20.00',total:'180.00',customer:'Sita',customer_id:41,mobile:'9800000001',date:'2026-12-01',reference:'B-1',sale_id:4,branch:'Main',billed_by:'Owner'}]),total:'180.00'} as never;
 if(path==='sales/items-report')return {...directory([{id:1,product_id:1,sku:'FT1',name:'Floor tile',category:'Tiles',quantity:'2.000',unit:'Box',gross:'200.00',discount:'20.00',total:'180.00',bills:1}]),total:'180.00',legacy_bills:0} as never;
 return directory([]) as never;
})});
afterEach(cleanup);
it('previews both discount levels with exact currency rounding',()=>{
 const items=[{product:1,quantity:'2',unit_price:'100',discount_type:'percent',discount_value:'10'},{product:2,quantity:'1',unit_price:'50',discount_type:'none',discount_value:'0'}];
 expect(billPreview(items,'percent','10')).toMatchObject({subtotal:'250.00',itemDiscount:'20.00',billDiscount:'23.00',total:'207.00'});
 expect(billPreview([{...items[0],quantity:'0.005',unit_price:'1',discount_type:'none'}],'none','0').total).toBe('0.01');
 expect(billPreview(items,'percent','100').total).toBe('0.00');
});
it('selects a real product, displays its branch stock and calculates discounts',async()=>{
 function Form(){const [items,setItems]=useState<InventoryLineInput[]>([]),[discount,setDiscount]=useState({type:'none',value:'0'});return <InventoryBillEditor branch="1" items={items} onChange={setItems} discountType={discount.type} discountValue={discount.value} onDiscount={(type,value)=>setDiscount({type,value})}/>}
 render(<Form/>);fireEvent.focus(screen.getByLabelText('Add inventory product'));
 fireEvent.click(await screen.findByRole('option',{name:/FT1.*Floor tile/}));
 fireEvent.change(screen.getByLabelText('Floor tile quantity'),{target:{value:'2'}});
 fireEvent.change(screen.getByLabelText('Floor tile discount type'),{target:{value:'percent'}});
 fireEvent.change(screen.getByLabelText('Floor tile discount value'),{target:{value:'10'}});
 fireEvent.change(screen.getByLabelText('Bill discount type'),{target:{value:'amount'}});
 fireEvent.change(screen.getByLabelText('Bill discount value'),{target:{value:'5'}});
 expect(screen.getByText(/Available 100.000/)).toBeTruthy();expect(screen.getByText('175.00')).toBeTruthy();
 expect(get).toHaveBeenCalledWith('inventory/products',expect.objectContaining({branch:'1',status:'Active'}),expect.any(AbortSignal));
});
it('creates a catalogue product and submits a reasoned stock adjustment with a version',async()=>{
 render(<InventoryPage/>);fireEvent.click(await screen.findByRole('button',{name:'Add product'}));
 fireEvent.change(screen.getByLabelText('Product name'),{target:{value:'New tile'}});fireEvent.change(screen.getByLabelText('SKU'),{target:{value:'NT1'}});fireEvent.change(screen.getByLabelText('Selling price NPR'),{target:{value:'45.50'}});
 fireEvent.click(screen.getByRole('button',{name:'Save product'}));
 await waitFor(()=>expect(mutate).toHaveBeenCalledWith('inventory/products',expect.objectContaining({name:'New tile',sku:'NT1',selling_price:'45.50'})));
 fireEvent.click(await screen.findByRole('button',{name:'Adjust stock'}));
 await screen.findByText('100.000 Box');
 fireEvent.change(screen.getByLabelText('Quantity'),{target:{value:'5'}});fireEvent.change(screen.getByLabelText('Adjustment reason'),{target:{value:'New delivery'}});fireEvent.click(screen.getByRole('button',{name:'Save adjustment'}));
 await waitFor(()=>expect(mutate).toHaveBeenCalledWith('inventory/adjustments',expect.objectContaining({product:1,branch:1,quantity:'5',reason:'New delivery',version:3,mode:'add',request_id:expect.any(String)})));
});
it('expands item sales into buyer quantities and exports the exact filtered buyers',async()=>{
 const open=vi.fn();render(<ItemSalesReport onBill={open}/>);
 fireEvent.change(screen.getByLabelText('Sales from'),{target:{value:'2026-12-01'}});
 fireEvent.click(await screen.findByRole('button',{name:'Show buyers for Floor tile'}));
 await screen.findByText('Sita');
 const section=screen.getByText('Floor tile · 1 purchases').closest('section')!;
 expect(within(section).getByText('2.000 Box')).toBeTruthy();
 fireEvent.click(within(section).getByRole('button',{name:'CSV'}));
 await waitFor(()=>expect(exportRecords).toHaveBeenCalledWith('sales/items-report',expect.objectContaining({from:'2026-12-01',product:1,view:'buyers'}),'csv'));
 fireEvent.click(within(section).getByRole('button',{name:/B-1/}));expect(open).toHaveBeenCalledWith(4);
});

it('keeps the selected period when switching between bill and item reporting',async()=>{
 render(<SalesHistory/>);
 fireEvent.change(screen.getByLabelText('Sales from'),{target:{value:'2026-12-01'}});
 fireEvent.click(screen.getByRole('button',{name:'Item level'}));
 expect((screen.getByLabelText('Sales from') as HTMLInputElement).value).toBe('2026-12-01');
 fireEvent.change(screen.getByLabelText('Sales to'),{target:{value:'2026-12-10'}});
 fireEvent.click(screen.getByRole('button',{name:'Bill level'}));
 expect((screen.getByLabelText('Sales to') as HTMLInputElement).value).toBe('2026-12-10');
 await waitFor(()=>expect(get).toHaveBeenCalledWith('sales',expect.objectContaining({from:'2026-12-01',to:'2026-12-10'}),expect.any(AbortSignal)));
});
