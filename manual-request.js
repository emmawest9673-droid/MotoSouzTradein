// Shared individual-valuation form for the customer site and local calculator.
window.ManualRequest=(()=>{
  let setup={cities:[],enabled:false},dialog,context=null,sending=false,submitted=false,trigger;
  const id=name=>'manual-'+name;
  const node=name=>document.getElementById(id(name));
  function ensureDialog(){
    if(dialog)return;
    dialog=document.createElement('dialog');dialog.id=id('application');dialog.className='manual-request-dialog';
    dialog.setAttribute('aria-labelledby',id('title'));dialog.setAttribute('aria-describedby',id('intro'));
    // All markup is static. Client-entered text is assigned with textContent/value.
    dialog.innerHTML=`<button type="button" id="manual-close" class="manual-close" aria-label="Закрыть заявку">×</button>
      <h2 id="manual-title">Заявка на расчёт стоимости</h2><p id="manual-intro">Заполните данные о себе и технике. Менеджер рассчитает стоимость и свяжется с вами.</p>
      <p id="manual-summary" class="manual-summary"></p>
      <form id="manual-form"><fieldset id="manual-fields"><legend class="sr-only">Контакты и описание техники</legend>
      <label>Ваше имя<input id="manual-name" name="name" autocomplete="given-name" maxlength="80" required></label>
      <label>Номер телефона<input id="manual-phone" name="phone" type="tel" autocomplete="tel" placeholder="+7 999 123-45-67" maxlength="30" required></label>
      <label>Город магазина<select id="manual-city" name="city" required></select></label>
      <label>Пробег или моточасы<input id="manual-usage" name="usage" placeholder="Например, 2 000 км или 120 моточасов" maxlength="50" required></label>
      <label>Описание техники<textarea id="manual-condition" name="condition" rows="4" placeholder="Состояние, комплектация, повреждения и ремонты" maxlength="2000" required></textarea></label>
      <label class="manual-honeypot" aria-hidden="true">Сайт<input id="manual-website" name="website" tabindex="-1" autocomplete="off"></label>
      <label class="manual-consent"><input id="manual-consent" type="checkbox" required><span>Даю согласие на обработку контактных данных и сведений о технике для рассмотрения заявки на трейд-ин. <a id="manual-privacy" hidden target="_blank" rel="noopener noreferrer">Политика обработки данных</a></span></label>
      <button id="manual-send" type="submit">Отправить заявку на расчёт</button></fieldset>
      <p id="manual-connection" class="manual-note"></p><p id="manual-error" role="alert"></p><p id="manual-success" role="status" hidden></p></form>`;
    document.body.append(dialog);
    node('close').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('cancel',event=>{if(sending)event.preventDefault();});
    dialog.addEventListener('close',()=>{document.body.classList.remove('manual-modal-open');trigger?.focus({preventScroll:true});});
    let outsidePress=false;
    const outside=event=>{const box=dialog.getBoundingClientRect();return event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom;};
    dialog.addEventListener('pointerdown',event=>{outsidePress=outside(event);});
    dialog.addEventListener('click',event=>{if(outsidePress && outside(event) && !sending)dialog.close();outsidePress=false;});
    node('form').addEventListener('submit',submit);
  }
  async function submit(event){
    event.preventDefault();if(sending || submitted || !setup.enabled || !context || !node('form').reportValidity())return;
    node('error').textContent='';
    if(!/^[78]\d{10}$/.test(node('phone').value.replace(/\D/g,''))){node('error').textContent='Укажите телефон: +7 и ещё 10 цифр.';return;}
    const payload={...context,kind:'manual',name:node('name').value,phone:node('phone').value,city:node('city').value,usage:node('usage').value,condition:node('condition').value,consent:node('consent').checked,website:node('website').value,issues:[]};
    sending=true;node('fields').disabled=true;node('close').disabled=true;node('send').textContent='Отправляем…';
    try{
      const response=await fetch('/api/applications',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const result=await response.json();if(!response.ok || !result.ok || !result.id)throw new Error(result.error || 'Не удалось подтвердить отправку заявки.');
      submitted=true;node('success').hidden=false;node('success').textContent='Заявка №'+result.id+' на расчёт принята. Менеджер магазина в городе '+payload.city+' свяжется с вами.';node('send').textContent='Заявка отправлена';
    }catch(error){node('error').textContent=error.message;node('send').textContent='Отправить заявку на расчёт';}
    finally{sending=false;node('fields').disabled=submitted;node('close').disabled=false;node('send').disabled=submitted || !setup.enabled;}
  }
  function configure(data){setup={cities:data.cities || [],enabled:data.manualConnected===true,privacyUrl:data.privacyUrl};}
  function open({model,year,type,city}){
    if(sending)return;
    ensureDialog();if(dialog.open)return;
    const name=model.trim();if(!name || name.length>160)return;
    context={customModel:name,year,type};trigger=document.activeElement;submitted=false;
    node('summary').textContent=name+' · '+year+' год';
    node('city').replaceChildren();
    const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Выберите город';node('city').append(placeholder);
    for(const name of setup.cities){const option=document.createElement('option');option.value=name;option.textContent=name;node('city').append(option);}
    node('city').value=setup.cities.includes(city)?city:'';
    node('fields').disabled=false;node('send').disabled=!setup.enabled;node('send').textContent='Отправить заявку на расчёт';
    node('error').textContent='';node('success').hidden=true;node('consent').checked=false;
    node('connection').textContent=setup.enabled?'Заявку получит команда выбранного магазина.':'Отправка заявок станет доступна после подключения магазина. Сейчас можно проверить заполнение формы.';
    node('privacy').hidden=!setup.privacyUrl;if(setup.privacyUrl)node('privacy').href=setup.privacyUrl;
    dialog.showModal();document.body.classList.add('manual-modal-open');node('name').focus({preventScroll:true});
  }
  return {configure,open};
})();
