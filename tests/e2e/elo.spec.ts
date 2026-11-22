import {test,expect} from '@playwright/test';
test('visitor explores and follows publication from a separate operator client',async({browser,page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Sua fé encontra companhia.'})).toBeVisible();
 await page.getByRole('link',{name:'Acompanhar culto'}).first().click();await expect(page.getByRole('heading',{name:'Culto de celebração'})).toBeVisible();
 const context=await browser.newContext();const operator=await context.newPage();
 await operator.goto('/');await operator.getByRole('button',{name:'Perfis de demonstração'}).click();await operator.getByRole('button',{name:'Pastor e administrador'}).click();
 await operator.goto('/painel/culto');await operator.getByRole('button',{name:'Selecionar Salmos 23'}).click();await operator.getByRole('button',{name:'Publicar para a igreja'}).click();
 await expect(page.getByRole('heading',{name:'Salmos 23',exact:true})).toBeVisible();await context.close();
});
test('member saves personal note, completes reading and joins an event',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Perfis de demonstração'}).click();await page.getByRole('button',{name:'Fiel · Lucas'}).click();
 await page.goto('/meu-espaco');await page.getByRole('button',{name:'Nova anotação'}).click();await page.getByLabel('Título').fill('Aprendizado do culto');await page.getByLabel('Seu texto').fill('Quero cultivar a oração todos os dias.');await page.getByRole('button',{name:'Salvar anotação'}).click();await expect(page.getByText('Aprendizado do culto')).toBeVisible();
 await page.goto('/aprender/plano-recomecar');await page.getByRole('button',{name:'Concluir leitura'}).click();await expect(page.getByRole('button',{name:'Leitura concluída'})).toBeVisible();
 await page.goto('/comunidade/evento-encontro');await page.getByRole('button',{name:'Quero participar'}).click();await expect(page.getByRole('button',{name:'Cancelar minha inscrição'})).toBeVisible();
});
test('mobile navigation and privacy after logout',async({page})=>{
 await page.setViewportSize({width:360,height:800});await page.goto('/');await expect(page.locator('body')).toHaveJSProperty('scrollWidth',360);
 await page.getByRole('button',{name:'Perfis de demonstração'}).click();await page.getByRole('button',{name:'Fiel · Lucas'}).click();await page.goto('/meu-espaco');
 await page.getByRole('button',{name:'Sair do perfil'}).click();await expect(page.getByText('Aprendizado do culto')).toHaveCount(0);
});
test('offline logout immediately hides private notes',async({page,context})=>{
 await page.goto('/');await page.getByRole('button',{name:'Perfis de demonstração'}).click();await page.getByRole('button',{name:'Fiel · Lucas'}).click();await expect(page.getByRole('button',{name:'Sair do perfil'})).toBeVisible();await page.request.post('/api/me/notes',{data:{title:'Nota confidencial offline',body:'Não deve ficar visível após sair.'}});await page.goto('/meu-espaco');await expect(page.getByText('Nota confidencial offline')).toBeVisible();
 await context.setOffline(true);await page.getByRole('button',{name:'Sair do perfil'}).click();await expect(page.getByText('Nota confidencial offline')).toHaveCount(0);await context.setOffline(false);
});
