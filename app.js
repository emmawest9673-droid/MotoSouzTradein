const $ = id=>document.getElementById(id);
const money = value=>new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',maximumFractionDigits:0}).format(value);
let catalog, quote=null, revision=0, requestId=0, sending=false, submitted=false;
const manualMode=()=>$('manual-mode').checked;
const issues=()=>[...document.querySelectorAll('input[name=issue]:checked')].map(x=>x.value);
function option(value,text){const o=document.createElement('option');o.value=value;o.textContent=text;return o;}
function invalidate(){
  revision++;quote=null;$('amount').classList.remove('not-eligible');$('amount').replaceChildren(document.createTextNode('— ₽'));
  $('result-model').textContent='Ваш следующий шаг к новой технике';
  $('result-caption').textContent='Уточните модель и год, затем рассчитайте стоимость.';
  $('contact-fields').disabled=true;$('to-application').disabled=true;
  $('application-summary').textContent='Сначала рассчитайте стоимость вашей техники.';
  $('application').classList.remove('is-ready');
  $('quote-error').textContent='';$('application-error').textContent='';$('application-success').hidden=true;submitted=false;$('send-application').textContent='Отправить заявку';
}
function refreshModels(){
  if (!catalog) return;
  invalidate();const previousBrand=$('brand').value;const type=document.querySelector('input[name=type]:checked').value;
  const categoryModels=catalog.models.filter(x=>x.type===type);
  const available=categoryModels.length>0;
  $('brand').replaceChildren(option('','Выберите марку'));
  for(const source of catalog.brands){
    const hasModels=categoryModels.some(x=>x.brand===source.brand);
    if(!hasModels && !source.categories?.includes(type))continue;
    const item=option(source.brand,source.brand+(hasModels?'':' — цены уточняются'));
    item.disabled=!hasModels;$('brand').append(item);
    if(source.brand===previousBrand && hasModels)$('brand').value=previousBrand;
  }
  const brand=$('brand').value;
  $('brand').disabled=!available;$('calculate').disabled=!available;
  const models=categoryModels.filter(x=>x.brand===brand);
  $('model').replaceChildren(option('',brand?'Выберите модель':'Сначала выберите марку'));
  models.forEach(x=>$('model').append(option(x.id,x.name)));$('model').disabled=!models.length;
  if(!available){$('model').replaceChildren(option('','Оставьте заявку на расчёт'));$('catalog-note').textContent='Для этой категории пока нет цен. Выберите «Моей модели нет в списке», чтобы оставить заявку на расчёт.';}
  else $('catalog-note').textContent='Выберите точную модификацию вашей техники.';
  modelAvailability();
}
function modelAvailability(){
  const manual=manualMode(),selected=catalog?.models.find(x=>x.id===$('model').value);
  $('custom-model-field').hidden=!manual;$('custom-model').disabled=!manual;$('custom-model').required=manual;
  $('brand').required=!manual;$('model').required=!manual;
  if(manual){$('brand').disabled=true;$('model').disabled=true;}
  $('calculate').disabled=manual?!$('custom-model').value.trim():!selected;
  if(manual)$('catalog-note').textContent='Укажите марку и модель. После нажатия откроется заявка на расчёт стоимости.';
  else if(selected?.available===false)$('catalog-note').textContent='Для этой модели стоимость рассчитает менеджер. Нажмите «Рассчитать стоимость», чтобы оставить заявку.';
  else if(selected)$('catalog-note').textContent='Проверьте модификацию, объём двигателя и размер колёс.';
}
function updateCondition(){const noted=issues().length>0;$('condition-note').textContent=noted?'Это предварительная оценка. Повреждения и ремонт менеджер рассмотрит отдельно; итоговая сумма может быть ниже.':'Окончательную сумму подтвердим после осмотра техники.';}
async function post(path,data){const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const body=await res.json();if(!res.ok)throw new Error(body.error || 'Не удалось выполнить запрос. Попробуйте позже.');return body;}
$('quote-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const selected=catalog?.models.find(model=>model.id===$('model').value);
  if(manualMode() || selected?.available===false){
    if(!$('quote-form').reportValidity())return;
    window.ManualRequest.open({model:manualMode()?$('custom-model').value:selected.brand+' '+selected.name,year:Number($('year').value),type:document.querySelector('input[name=type]:checked').value,city:$('city').value});
    return;
  }
  const version=revision;const id=++requestId;$('quote-error').textContent='';$('calculate').disabled=true;$('calculate').textContent='Рассчитываем…';
  try{
    const year=Number($('year').value);
    const localAmount=typeof selected?.rrp==='number'
      ? Math.round(selected.rrp*(1-(typeof selected.discountRate==='number'?selected.discountRate:0.35)))
      : (typeof selected?.amount==='number' ? selected.amount : null);
    const result=localAmount!==null
      ? {model:{id:selected.id,brand:selected.brand,name:selected.name,type:selected.type,available:selected.available},year,eligible:year>=catalog.currentYear-3 && year<=catalog.currentYear,amount:localAmount}
      : await post('/api/estimate',{modelId:$('model').value,year});
    if(version!==revision||id!==requestId)return;
    if(!result.eligible){$('amount').textContent='Вне программы';$('amount').classList.add('not-eligible');$('result-model').textContent=result.model.brand+' '+result.model.name;$('result-caption').textContent='По программе принимается техника не старше трёх лет. Для выбранного года стандартный расчёт недоступен.';return;}
    quote=result;submitted=false;$('amount').classList.remove('not-eligible');$('amount').textContent=money(result.amount);$('result-model').textContent=result.model.brand+' '+result.model.name+' · '+result.year+' г.';
    $('result-caption').textContent='В зачёт стоимости вашей следующей техники.';
    $('contact-fields').disabled=false;$('to-application').disabled=false;$('application-summary').textContent=result.model.brand+' '+result.model.name+'\n'+result.year+' год · '+money(result.amount);updateCondition();
    $('application').classList.add('is-ready');
    $('send-application').disabled=!catalog.connected;
  }catch(error){if(version===revision)$('quote-error').textContent=error.message;}finally{if(id===requestId){modelAvailability();$('calculate').textContent='Рассчитать стоимость';}}
});
const applicationDialog=$('application');
function closeApplication(){applicationDialog.close();}
$('to-application').addEventListener('click',()=>{
  if(!quote || !quote.eligible || applicationDialog.open)return;
  applicationDialog.showModal();document.body.classList.add('modal-open');
  $('name').focus({preventScroll:true});
});
$('close-application').addEventListener('click',closeApplication);
applicationDialog.addEventListener('close',()=>{
  document.body.classList.remove('modal-open');
  $('to-application').focus({preventScroll:true});
});
const outsideDialog=event=>{const box=applicationDialog.getBoundingClientRect();return event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom;};
let backdropPress=false;
applicationDialog.addEventListener('pointerdown',event=>{backdropPress=outsideDialog(event);});
applicationDialog.addEventListener('click',event=>{if(backdropPress && outsideDialog(event))closeApplication();backdropPress=false;});
if(location.hash==='#application')history.replaceState(null,'','#calculator');
$('brand').addEventListener('change',refreshModels);document.querySelectorAll('input[name=type]').forEach(x=>x.addEventListener('change',refreshModels));$('model').addEventListener('change',()=>{invalidate();modelAvailability();});$('year').addEventListener('change',invalidate);document.querySelectorAll('input[name=issue]').forEach(x=>x.addEventListener('change',updateCondition));
$('manual-mode').addEventListener('change',()=>{refreshModels();if(manualMode())$('custom-model').focus();});
$('custom-model').addEventListener('input',()=>{invalidate();modelAvailability();});
$('city').addEventListener('change',()=>{$('city-note').textContent=$('city').value?'Выбран магазин: '+$('city').value+'. Заявка будет направлена команде этого города.':'Вашей заявкой займётся команда выбранного города.';});
$('application-form').addEventListener('submit',async e=>{
  e.preventDefault();if(!quote||!catalog.connected||sending||submitted)return;
  const payload={modelId:quote.model.id,year:quote.year,name:$('name').value,phone:$('phone').value,city:$('city').value,issues:issues(),condition:$('condition').value,desired:$('desired').value,usage:$('usage').value,consent:$('consent').checked,website:e.target.elements.website.value};
  if(!/^[78]\d{10}$/.test(payload.phone.replace(/\D/g,''))){$('application-error').textContent='Укажите телефон: +7 и ещё 10 цифр.';return;}
  sending=true;$('send-application').disabled=true;$('send-application').textContent='Отправляем…';$('application-error').textContent='';
  try{const result=await post('/api/applications',payload);submitted=true;$('application-success').hidden=false;$('application-success').textContent='Заявка №'+result.id+' принята. Менеджер магазина в городе '+payload.city+' свяжется с вами.';$('send-application').textContent='Заявка отправлена';$('contact-fields').disabled=true;}
  catch(error){$('application-error').textContent=error.message;$('send-application').textContent='Отправить заявку';$('send-application').disabled=false;}finally{sending=false;}
});
async function init(){
  try{
    const response=await fetch('./data/catalog.json',{cache:'no-cache'});
    if(!response.ok)throw new Error();
    catalog=await response.json();
    const existingIds=new Set(catalog.models.map(m=>m.id));
    for(const extraUrl of ['./data/tmbk.json','./data/rm.json','./data/brz.json','./data/motoland.json','./data/vmc.json','./data/gladiator-atv.json','./data/stels.json','./data/racer.json','./data/avantis.json','./data/voge.json','./data/bajaj.json','./data/oxo.json','./data/yacota.json']){
      try{
        const extraResp=await fetch(extraUrl,{cache:'no-cache'});
        if(!extraResp.ok)continue;
        const extra=await extraResp.json();
        const rate=typeof extra.discountRate==='number'?extra.discountRate:0.35;
        const extraBrands=Array.isArray(extra.brands)?extra.brands:(extra.brand?[extra.brand]:[]);
        for(const br of extraBrands){
          if(br && !catalog.brands.some(b=>b.brand===br.brand))catalog.brands.push(br);
        }
        for(const model of (extra.models || [])){
          if(!existingIds.has(model.id)){
            existingIds.add(model.id);
            catalog.models.push(typeof model.rrp==='number'?{...model,discountRate:rate}:model);
          }
        }
      }catch{}
    }
    catalog.brands.forEach(x=>{const label=document.createElement('span');label.textContent=x.brand;$('brands').append(label);});
    for(let year=catalog.currentYear;year>=catalog.currentYear-2;year--)$('year').append(option(year,year));
    catalog.cities.forEach(city=>$('city').append(option(city,city)));
    window.ManualRequest.configure(catalog);refreshModels();
    if(catalog.connected){$('connection-note').textContent='Заявка поступит в выбранный магазин. Менеджер свяжется с вами по указанному телефону.';$('prototype').hidden=true;if(catalog.privacyUrl){$('privacy-link').href=catalog.privacyUrl;$('privacy-link').hidden=false;}}
  }catch{$('quote-error').textContent='Не удалось загрузить каталог. Обновите страницу.';$('calculate').disabled=true;}
}
init();
