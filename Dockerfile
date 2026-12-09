FROM php:8.2-apache
RUN docker-php-ext-install pdo_mysql
RUN { echo "upload_max_filesize=32M"; echo "post_max_size=40M"; } > /usr/local/etc/php/conf.d/uploads.ini
COPY . /var/www/html/
RUN mkdir -p /var/www/html/uploads && chown -R www-data:www-data /var/www/html/uploads
