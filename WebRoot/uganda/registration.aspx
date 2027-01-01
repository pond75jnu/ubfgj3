<%@ Page Title="등록관리" Language="C#" MasterPageFile="~/master/master_main.master" Inherits="UgandaPage" %>
<%@ Register TagPrefix="ubfgj3_uc" TagName="left_menu" Src="~/userControl/left_menu.ascx" %>
<asp:Content ContentPlaceHolderID="head" runat="server">
<link rel="stylesheet" href="/common/css/uganda.css?v=4"/>
</asp:Content>
<asp:Content ContentPlaceHolderID="ContentPlaceHolder1" runat="server">
<div class="mx-auto w-full max-w-[1440px] px-4 pb-12 sm:px-6 lg:px-8">
    <div class="grid grid-cols-1 gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        <ubfgj3_uc:left_menu ID="id_left_menu" runat="server" />
        <section id="uganda" data-kind="registration" class="min-w-0 space-y-6">
            <div class="border-b border-hairline pb-4">
                <h1 class="font-semibold text-ink"><%: Page.Title %></h1>
            </div>
            <div id="ugBody" aria-live="polite">자료를 불러오는 중입니다.</div>
        </section>
    </div>
</div>
</asp:Content>
