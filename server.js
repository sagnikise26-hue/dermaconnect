const config=require("./src/config");
const {createApp}=require("./src/app");

async function start(){
  const app=await createApp();
  const server=app.listen(config.port,()=>{
    console.log(`DermaConnect running at http://localhost:${config.port}`);
    console.log(`Clinician workspace: http://localhost:${config.port}/doctor.html`);
  });
  const close=()=>server.close(()=>{app.locals.close();process.exit(0);});
  process.once("SIGINT",close);
  process.once("SIGTERM",close);
  return server;
}

if(require.main===module)start().catch(error=>{console.error("[FATAL] Failed to start DermaConnect",error);process.exitCode=1;});

module.exports={createApp,start};
