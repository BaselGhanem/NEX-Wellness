export const store = 'https://shop.nexoffic.com/';
const image = (group,file) => new URL('storage/'+group+'/'+file+'.jpg',store).href;
const product = (id,name,short,category,brand,unit,retail,accent,surface,detail,slug,hero,card) => Object.freeze({
 id,name,short,category,brand,unit,retail,accent,surface,detail,url:new URL('shop/'+slug,store).href,
 hero:new URL('./assets/nex/'+id+'-product-20261229.webp',import.meta.url).href,card:new URL('./assets/nex/'+id+'-product-20261229.webp',import.meta.url).href,
 sourceHero:image('ingredients',hero),sourceCard:image('products/gallery',card)
});
export const catalog=Object.freeze([
 product('glow','Skin Solution Brightening Serum (GLOW)','Vitamin C Brightening Serum','Serums','JKOSMEC','serums',33.99,'#F26407','#FEF3EB','32 mL','skin-solution-brightening-serum-glow','pQ65BXBZxlT17cx5gVxTSBrClgN32z8eqT2wChQn','MM1CC21L28FxXRO6S5FG6ibsGKrGtofb3hDDuoVM'),
 product('firm','Skin Solution Firming Serum - Collagen','Collagen Firming Serum','Serums','JKOSMEC','serums',37.99,'#DE4A86','#FCF1F5','32 mL','skin-solution-firming-serum-collagen','kYMxSOCUTgkdxaejoColafhpqbvE6n1PniaxYHIF','SFlEfPV2zj0DbmDnDmwxZl05MMB6UkYss5ancHYN'),
 product('cream','Skin Solution Moisturizing Face Cream - Hyaluron','Hyaluronic Moisturizing Cream','Moisturizers','JKOSMEC','routine',25.99,'#2E7FB8','#EEF5F9','50 mL','skin-solution-moisturizing-face-cream-hyaluron','nBkxFRHkVzGOrT4PsZchdRTjWo9cS4G87SgJFdLA','G5ecBOLOxnabl4RRAnpHnoj1GrdCi5UFyCwZk0Tz'),
 product('eye','Collagen Eye Zone Mask','Collagen Eye Mask','Under Eye Mask','JKOSMEC','routine',6.99,'#E63889','#FDEFF6','30 sheets · 30 g','collagen-eye-zone-mask','7RgQxAKjnhlqFtGuWgmfwPLbHUHi5lQhhlWlu37C','wUMUkrBlcN6MA4R1kJA3Gl9i0RC14NFzvymLPLIN'),
 product('foam','Snail & Hyaluron Cleanser Foam','Snail & Hyaluron Cleanser','Cleansers','Snail & Hyaluron','routine',20.99,'#AE846E','#F9F5F3','Foaming cleanser','snail-hyaluron-cleanser-foam','DcpCnLAhCIBsREiE46kLXudwaBe6zTVjuLdSURO4','iPQlEGZtKYNF3PsHiKhgLRZaciHMiGcyqWBqGP5g')
]);
export const routine=Object.freeze([['foam','Cleanse'],['eye','Treat'],['firm','Firm'],['glow','Brighten'],['cream','Hydrate']]);

// The authenticated product master keeps its own immutable commercial IDs.
const liveCatalogIds=Object.freeze({'NX-CEZM':'eye','NX-CFS':'firm','NX-HMC':'cream','NX-SHF':'foam','NX-VCBS':'glow'});
export function catalogForProduct(id){
 const key=Object.hasOwn(liveCatalogIds,id)?liveCatalogIds[id]:id;
 return catalog.find(p=>p.id===key);
}
