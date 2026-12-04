//+------------------------------------------------------------------+
//|                                           FundedNextMonitor.mq5  |
//|                    Envia snapshot de cuenta y posiciones a Vercel|
//+------------------------------------------------------------------+
#property copyright "FundedNext Monitor"
#property version   "1.00"
#property strict

input string InpApiUrl        = "https://fundednext-dashboard.vercel.app/api/ingest"; // URL API Ingest
input string InpIngestToken   = "PON_AQUI_TU_INGEST_TOKEN";                            // INGEST_TOKEN (Vercel)
input string InpLabel         = "FN 6K #1";                                          // Nombre visible de la cuenta
input string InpPhase         = "Fase 1";                                            // Fase (Fase 1 / Fase 2 / Funded)
input string InpPcName        = "VPS-1";                                             // Nombre PC o VPS
input string InpNote          = "Activo";                                            // Nota / Estado EA
input double InpInitialSize   = 6000.0;                                              // Tamano inicial cuenta ($)
input double InpTargetPct     = 8.0;                                                 // Meta ganancia (%) (0 = ocultar)
input double InpMaxDdPct      = 10.0;                                                // Drawdown maximo (%)
input bool   InpIsTrailingMLL = false;                                               // MLL dinamico (trailing)
input int    InpCheckSec      = 10;                                                  // Revisar cambios cada (seg)
input int    InpHeartbeatSec  = 60;                                                  // Envio minimo sin cambios (seg)
input double InpMinEquityDelta= 1.0;                                                 // Cambio minimo equidad para enviar ($)

datetime g_lastSentTime      = 0;
double   g_lastBalance       = -1.0;
double   g_lastEquity        = -1.0;
int      g_lastPosCount      = -1;
string   g_lastPositionsJson = "";

//+------------------------------------------------------------------+
int OnInit()
{
   int sec = MathMax(3, InpCheckSec);
   EventSetTimer(sec);
   CheckAndSend(true);
   return(INIT_SUCCEEDED);
}

//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   EventKillTimer();
}

//+------------------------------------------------------------------+
void OnTimer()
{
   CheckAndSend(false);
}

//+------------------------------------------------------------------+
string EscapeJson(const string s)
{
   string out = s;
   StringReplace(out, "\\", "\\\\");
   StringReplace(out, "\"", "\\\"");
   StringReplace(out, "\r", " ");
   StringReplace(out, "\n", " ");
   return out;
}

//+------------------------------------------------------------------+
double CalcClosedPnlToday()
{
   datetime now = TimeCurrent();
   MqlDateTime dt;
   TimeToStruct(now, dt);
   dt.hour = 0;
   dt.min  = 0;
   dt.sec  = 0;
   datetime dayStart = StructToTime(dt);

   if(!HistorySelect(dayStart, now))
      return 0.0;

   double total = 0.0;
   int deals = HistoryDealsTotal();
   for(int i = 0; i < deals; i++)
   {
      ulong ticket = HistoryDealGetTicket(i);
      if(ticket == 0) continue;

      long dealType = HistoryDealGetInteger(ticket, DEAL_TYPE);
      if(dealType == DEAL_TYPE_BUY || dealType == DEAL_TYPE_SELL)
      {
         total += HistoryDealGetDouble(ticket, DEAL_PROFIT);
         total += HistoryDealGetDouble(ticket, DEAL_SWAP);
         total += HistoryDealGetDouble(ticket, DEAL_COMMISSION);
      }
   }
   return total;
}

//+------------------------------------------------------------------+
string BuildPositionsJson()
{
   string arr = "[";
   int total = PositionsTotal();
   bool first = true;

   for(int i = 0; i < total; i++)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0) continue;

      string symbol    = PositionGetString(POSITION_SYMBOL);
      long   posType   = PositionGetInteger(POSITION_TYPE);
      string typeStr   = (posType == POSITION_TYPE_BUY) ? "BUY" : "SELL";
      double lots      = PositionGetDouble(POSITION_VOLUME);
      double openPrice = PositionGetDouble(POSITION_PRICE_OPEN);
      double sl        = PositionGetDouble(POSITION_SL);
      double tp        = PositionGetDouble(POSITION_TP);
      double profit    = PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP);

      int digits = (int)SymbolInfoInteger(symbol, SYMBOL_DIGITS);
      if(digits <= 0) digits = 5;

      if(!first) arr += ",";
      first = false;

      arr += "{";
      arr += "\"symbol\":\"" + EscapeJson(symbol) + "\",";
      arr += "\"type\":\"" + typeStr + "\",";
      arr += "\"lots\":" + DoubleToString(lots, 2) + ",";
      arr += "\"openPrice\":" + DoubleToString(openPrice, digits) + ",";
      arr += "\"sl\":" + DoubleToString(sl, digits) + ",";
      arr += "\"tp\":" + DoubleToString(tp, digits) + ",";
      arr += "\"profit\":" + DoubleToString(profit, 2);
      arr += "}";
   }

   arr += "]";
   return arr;
}

//+------------------------------------------------------------------+
void CheckAndSend(const bool forceSend)
{
   double balance   = AccountInfoDouble(ACCOUNT_BALANCE);
   double equity    = AccountInfoDouble(ACCOUNT_EQUITY);
   int    posCount  = PositionsTotal();
   string positions = BuildPositionsJson();
   datetime nowLocal = TimeLocal();

   bool changed = forceSend || (g_lastSentTime == 0);
   if(posCount != g_lastPosCount)                        changed = true;
   if(MathAbs(balance - g_lastBalance) >= 0.01)          changed = true;
   if(posCount > 0 && MathAbs(equity - g_lastEquity) >= InpMinEquityDelta) changed = true;
   if(positions != g_lastPositionsJson)                  changed = true;
   if((int)(nowLocal - g_lastSentTime) >= MathMax(15, InpHeartbeatSec)) changed = true;

   if(!changed)
      return;

   long   loginNum  = AccountInfoInteger(ACCOUNT_LOGIN);
   string login     = IntegerToString(loginNum);
   string label     = (StringLen(InpLabel) > 0) ? InpLabel : ("Cuenta " + login);
   double floating  = AccountInfoDouble(ACCOUNT_PROFIT);
   double dailyPnl  = CalcClosedPnlToday() + floating;
   string srvTime   = TimeToString(TimeCurrent(), TIME_MINUTES);

   string json = "{";
   json += "\"login\":\"" + EscapeJson(login) + "\",";
   json += "\"label\":\"" + EscapeJson(label) + "\",";
   json += "\"phase\":\"" + EscapeJson(InpPhase) + "\",";
   json += "\"pcName\":\"" + EscapeJson(InpPcName) + "\",";
   json += "\"note\":\"" + EscapeJson(InpNote) + "\",";
   json += "\"serverTimeStr\":\"" + EscapeJson(srvTime) + "\",";
   json += "\"balance\":" + DoubleToString(balance, 2) + ",";
   json += "\"equity\":" + DoubleToString(equity, 2) + ",";
   json += "\"floating\":" + DoubleToString(floating, 2) + ",";
   json += "\"dailyPnl\":" + DoubleToString(dailyPnl, 2) + ",";
   json += "\"initialSize\":" + DoubleToString(InpInitialSize, 2) + ",";
   json += "\"targetPct\":" + DoubleToString(InpTargetPct, 2) + ",";
   json += "\"maxDdPct\":" + DoubleToString(InpMaxDdPct, 2) + ",";
   json += "\"isTrailingMLL\":" + (InpIsTrailingMLL ? "true" : "false") + ",";
   json += "\"positions\":" + positions;
   json += "}";

   char postData[];
   int len = StringToCharArray(json, postData, 0, WHOLE_ARRAY, CP_UTF8);
   if(len > 0)
      ArrayResize(postData, len - 1);

   char   result[];
   string resultHeaders;
   string headers = "Content-Type: application/json\r\nAuthorization: Bearer " + InpIngestToken + "\r\n";

   ResetLastError();
   int status = WebRequest("POST", InpApiUrl, headers, 5000, postData, result, resultHeaders);

   if(status == -1)
   {
      int err = GetLastError();
      if(err == 4014)
         Print("[FundedNextMonitor] Error 4014: Agrega 'https://fundednext-dashboard.vercel.app' en Herramientas -> Opciones -> Asesores Expertos -> Permitir WebRequest.");
      else
         Print("[FundedNextMonitor] Error WebRequest: ", err);
      return;
   }

   if(status != 200)
   {
      string body = CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8);
      Print("[FundedNextMonitor] HTTP ", status, ": ", body);
      return;
   }

   g_lastSentTime      = nowLocal;
   g_lastBalance       = balance;
   g_lastEquity        = equity;
   g_lastPosCount      = posCount;
   g_lastPositionsJson = positions;
}
//+------------------------------------------------------------------+
