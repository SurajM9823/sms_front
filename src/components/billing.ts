export interface InventoryLineInput {product:number;quantity:string;unit_price:string;discount_type:string;discount_value:string;name?:string;unit?:string;available?:string;sku?:string}
function scaled(value:string,places:number):bigint{if(!/^\d+(\.\d*)?$/.test(value)||value.length>20)return 0n;const [whole,fraction='']=value.split('.');return BigInt(whole)*10n**BigInt(places)+BigInt((fraction+'0'.repeat(places)).slice(0,places))}
const round=(numerator:bigint,denominator:bigint)=>(numerator+denominator/2n)/denominator;
const discount=(base:bigint,type:string,value:string)=>type==='percent'?round(base*scaled(value,2),10000n):type==='amount'?scaled(value,2):0n;
export const moneyText=(value:bigint)=>{const sign=value<0n?'-':'';const absolute=value<0n?-value:value;return `${sign}${absolute/100n}.${String(absolute%100n).padStart(2,'0')}`};
export function billPreview(items:InventoryLineInput[],type:string,value:string){
 const lines=items.map(item=>{const gross=round(scaled(item.quantity,3)*scaled(item.unit_price,2),1000n);const reduction=discount(gross,item.discount_type,item.discount_value);return {gross,discount:reduction,net:gross-reduction}});
 const subtotal=lines.reduce((sum,line)=>sum+line.gross,0n),itemDiscount=lines.reduce((sum,line)=>sum+line.discount,0n),billDiscount=discount(subtotal-itemDiscount,type,value);
 return {lines,subtotal:moneyText(subtotal),itemDiscount:moneyText(itemDiscount),billDiscount:moneyText(billDiscount),total:moneyText(subtotal-itemDiscount-billDiscount)};
}
