import json,re,zipfile,pathlib
z=zipfile.ZipFile(pathlib.Path(__file__).resolve().parents[2]/'porbr2018_usfm.zip')
items=[]
for code,name,slug,chapter in [('JHN','João','joao',15),('JHN','João','joao',3),('PSA','Salmos','salmos',23),('PSA','Salmos','salmos',46),('MAT','Mateus','mateus',6),('JAS','Tiago','tiago',1)]:
 filename=next(n for n in z.namelist() if re.search('-'+code+'por',n))
 text=z.read(filename).decode('utf-8-sig')
 section=re.search(r'\\c '+str(chapter)+r'\s(.*?)(?=\\c |\Z)',text,re.S).group(1)
 verses=[]
 for match in re.finditer(r'\\v (\d+) (.*?)(?=\\v |\Z)',section,re.S):
  number,body=match.groups()
  body=re.sub(r'\\[fx] .*?\\[fx]\*','',body,flags=re.S)
  body=re.sub(r'\\(?:s\d?|r|d|ms\d?) [^\n]*','',body)
  body=re.sub(r'\\[a-z0-9]+\*?\s?','',body)
  body=' '.join(body.split())
  verses.append((number,body))
  items.append(dict(id=f'{slug}-{chapter}-{number}',kind='scripture',reference=f'{name} {chapter}:{number}',text=body,sourceLabel='Bíblia Livre · BLIVRE · fevereiro de 2018',licenseStatus='verified'))
 items.append(dict(id=f'{slug}-{chapter}',kind='scripture',reference=f'{name} {chapter}',text='\n\n'.join(n+' '+b for n,b in verses),sourceLabel='Bíblia Livre · BLIVRE · fevereiro de 2018',licenseStatus='verified'))
for n,title in [(1,'Chuvas de graça'),(15,'Conversão'),(187,'Mais perto quero estar'),(212,'Os guerreiros se preparam'),(545,'Porque Ele vive')]:
 items.append(dict(id=f'harpa-{n}',kind='hymn',reference=f'Harpa {n} · {title}',text=None,sourceLabel='Harpa Cristã · somente referência; letra não licenciada nesta demonstração',licenseStatus='reference_only'))
p=pathlib.Path(__file__).resolve().parents[1]/'server/library/catalog-data.json'
p.write_text(json.dumps(items,ensure_ascii=False,indent=2)+'\n')
print(f'{len(items)} itens importados; somente remoção de marcação USFM, sem modernização do texto.')
